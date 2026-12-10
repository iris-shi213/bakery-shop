-- 取货地点：大概区域公开显示；详细地址、地图和取货说明只给下过单的客户看
-- 合并 PR 之前运行一次（重复运行也没关系）

-- 公开的大概区域（例如「圣地亚哥 UTC 附近」）
alter table settings add column if not exists pickup_area text not null default '';
alter table settings add column if not exists pickup_area_en text not null default '';

-- 只有管理员能直接读写；客户只能通过 lookup_order（订单号+联系方式对上）拿到
create table if not exists private_settings (
  id int primary key default 1 check (id = 1),
  pickup_address text not null default '',
  pickup_note text not null default '',
  pickup_note_en text not null default ''
);
insert into private_settings (id) values (1) on conflict do nothing;
alter table private_settings enable row level security;
drop policy if exists "private settings admin" on private_settings;
create policy "private settings admin" on private_settings for all using (is_admin()) with check (is_admin());
grant select, insert, update on private_settings to authenticated;

-- 查询订单时附带详细地址
create or replace function lookup_order(p_order_no text, p_contact text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  ps private_settings%rowtype;
begin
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
  select * into ps from private_settings where id = 1;
  return jsonb_build_object(
    'pickup_address', coalesce(ps.pickup_address, ''),
    'pickup_note', coalesce(ps.pickup_note, ''),
    'pickup_note_en', coalesce(ps.pickup_note_en, ''),
    'order_no', o.order_no,
    'status', o.status,
    'pickup_date_id', o.pickup_date_id,
    'pickup_date', o.pickup_date,
    'pickup_label', o.pickup_label,
    'pickup_label_en', coalesce((select label_en from pickup_dates where id = o.pickup_date_id), ''),
    'deadline', order_deadline(o.pickup_date),
    'item_count', o.item_count,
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
