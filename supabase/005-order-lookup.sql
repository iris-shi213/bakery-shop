-- 顾客查询自己的订单：需要订单号 + 下单时填的联系方式都对上
-- 合并 PR 之前运行一次（重复运行也没关系）

-- 统一联系方式的写法：去掉空格、横杠、括号、点、加号，转小写；
-- 11 位且以 1 开头的美国号码去掉开头的 1（+1 619... 和 619... 视为同一个号码）
create or replace function norm_contact(t text) returns text
language sql immutable as $$
  select case
    when x ~ '^1[0-9]{10}$' then substr(x, 2)
    else x
  end
  from (select lower(regexp_replace(coalesce(t, ''), '[\s\-\(\)\.\+]', '', 'g')) as x) s;
$$;

create or replace function lookup_order(p_order_no text, p_contact text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  -- 稍微放慢一点，防止有人批量猜订单号
  perform pg_sleep(0.3);
  if coalesce(trim(p_order_no), '') = '' or coalesce(trim(p_contact), '') = '' then
    return null;
  end if;
  select * into o from orders
   where order_no = trim(both '#' from trim(p_order_no))
     and norm_contact(contact) = norm_contact(p_contact)
   limit 1;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'order_no', o.order_no,
    'status', o.status,
    'pickup_date', o.pickup_date,
    'pickup_label', o.pickup_label,
    'pickup_label_en', coalesce((select label_en from pickup_dates where id = o.pickup_date_id), ''),
    'total', o.total,
    'created_at', o.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_name', i.product_name,
        'product_name_en', coalesce(p.name_en, ''),
        'variant_name', i.variant_name,
        'variant_name_en', coalesce(v.name_en, ''),
        'qty', i.qty,
        'unit_price', i.unit_price) order by i.product_name)
      from order_items i
      left join variants v on v.id = i.variant_id
      left join products p on p.id = v.product_id
      where i.order_id = o.id), '[]'::jsonb)
  );
end $$;

grant execute on function lookup_order(text, text) to anon, authenticated;
