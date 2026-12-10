-- 客户自己改取货日期 / 取消订单，以及周五下午 2 点截单
-- 规则：截止时间 = 取货日之前最近的一个周五 14:00（太平洋时间）
--   周六、周日取货 → 当周周五；周一到周五取货 → 上一个周五
-- 截止后：不能下新单、不能改期、不能取消
-- 已付款的订单：可以改期，不能自己取消
-- 合并 PR 之前运行一次（重复运行也没关系）

alter table orders add column if not exists cancelled_by text;
alter table orders add column if not exists pickup_changed_at timestamptz;

create or replace function order_deadline(d date) returns timestamptz
language sql stable as $$
  select ((d - (case when (extract(dow from d)::int + 2) % 7 = 0 then 7
                     else (extract(dow from d)::int + 2) % 7 end))::timestamp
          + time '14:00') at time zone 'America/Los_Angeles';
$$;

-- 下单：加上截单检查（其余逻辑和之前一样）
create or replace function place_order(
  p_name text, p_contact text, p_note text, p_pickup_id uuid, p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_pick pickup_dates%rowtype;
  v_var variants%rowtype;
  v_prod products%rowtype;
  r record;
  v_price numeric;
  v_total numeric := 0;
  v_count int := 0;
  v_order_id uuid;
  v_no text;
  v_today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_contact), '') = '' then
    raise exception 'E_CONTACT';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'E_EMPTY';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'E_TOO_MANY';
  end if;

  select * into v_pick from pickup_dates where id = p_pickup_id for update;
  if not found or not v_pick.active or v_pick.date < v_today then
    raise exception 'E_DATE';
  end if;
  if now() > order_deadline(v_pick.date) then
    raise exception 'E_CUTOFF';
  end if;

  -- 随机 6 位订单号（100000–999999），和已有订单重复就再抽一次
  loop
    v_no := (100000 + floor(random() * 900000))::int::text;
    exit when not exists (select 1 from orders where order_no = v_no);
  end loop;
  insert into orders (order_no, customer_name, contact, note, pickup_date_id, pickup_date, pickup_label)
  values (v_no, left(trim(p_name), 50), left(trim(p_contact), 100),
          left(coalesce(p_note, ''), 500), v_pick.id, v_pick.date, v_pick.label)
  returning id into v_order_id;

  for r in
    select (e ->> 'variant_id')::uuid as vid, sum((e ->> 'qty')::int)::int as q
    from jsonb_array_elements(p_items) e
    group by 1 order by 1
  loop
    if r.q is null or r.q <= 0 or r.q > 99 then
      raise exception 'E_QTY';
    end if;
    select * into v_var from variants where id = r.vid for update;
    if not found then
      raise exception 'E_GONE';
    end if;
    select * into v_prod from products where id = v_var.product_id;
    if not v_prod.active then
      raise exception 'E_INACTIVE|%', v_var.id;
    end if;
    if v_var.stock is not null and v_var.stock < r.q then
      if v_var.stock = 0 then
        raise exception 'E_SOLDOUT|%', v_var.id;
      end if;
      raise exception 'E_STOCK|%|%', v_var.id, v_var.stock;
    end if;
    if v_var.stock is not null then
      update variants set stock = stock - r.q where id = v_var.id;
    end if;

    v_price := coalesce(v_var.sale_price, v_var.price);
    insert into order_items (order_id, variant_id, product_name, variant_name, unit_price, qty)
    values (v_order_id, v_var.id, v_prod.name, v_var.name, v_price, r.q);
    v_total := v_total + v_price * r.q;
    v_count := v_count + r.q;
  end loop;

  if v_pick.capacity is not null and v_pick.booked + v_count > v_pick.capacity then
    raise exception 'E_CAPACITY|%|%', v_pick.date, greatest(v_pick.capacity - v_pick.booked, 0);
  end if;
  update pickup_dates set booked = booked + v_count where id = v_pick.id;
  update orders set total = v_total, item_count = v_count where id = v_order_id;

  return jsonb_build_object('order_no', v_no, 'total', v_total,
                            'pickup_date', v_pick.date, 'pickup_label', v_pick.label,
                            'pickup_label_en', v_pick.label_en);
end $$;

grant execute on function place_order(text, text, text, uuid, jsonb) to anon, authenticated;

-- 查询：多返回截止时间
create or replace function lookup_order(p_order_no text, p_contact text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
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
  return jsonb_build_object(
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

-- 客户取消（只限待付款、截止前）
create or replace function customer_cancel_order(p_order_no text, p_contact text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  r record;
begin
  perform pg_sleep(0.3);
  select * into o from orders
   where order_no = trim(both '#' from trim(p_order_no))
     and norm_contact(contact) = norm_contact(p_contact)
   for update;
  if not found then raise exception 'E_NOT_FOUND'; end if;
  if o.status = 'paid' then raise exception 'E_PAID_NO_CANCEL'; end if;
  if o.status <> 'pending' then raise exception 'E_STATUS'; end if;
  if now() > order_deadline(o.pickup_date) then raise exception 'E_PAST_DEADLINE'; end if;

  for r in select variant_id, qty from order_items where order_id = o.id and variant_id is not null loop
    update variants set stock = stock + r.qty where id = r.variant_id and stock is not null;
  end loop;
  update pickup_dates set booked = greatest(booked - o.item_count, 0) where id = o.pickup_date_id;
  update orders set status = 'cancelled', cancelled_by = 'customer' where id = o.id;
end $$;
grant execute on function customer_cancel_order(text, text) to anon, authenticated;

-- 客户改取货日期（待付款或已付款、新旧日期都要在截止前、新日期要有名额）
create or replace function customer_change_pickup(p_order_no text, p_contact text, p_new_pickup_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  v_new pickup_dates%rowtype;
begin
  perform pg_sleep(0.3);
  select * into o from orders
   where order_no = trim(both '#' from trim(p_order_no))
     and norm_contact(contact) = norm_contact(p_contact)
   for update;
  if not found then raise exception 'E_NOT_FOUND'; end if;
  if o.status not in ('pending', 'paid') then raise exception 'E_STATUS'; end if;
  if now() > order_deadline(o.pickup_date) then raise exception 'E_PAST_DEADLINE'; end if;
  if p_new_pickup_id = o.pickup_date_id then raise exception 'E_SAME_DATE'; end if;

  -- 按 id 顺序锁两天的名额，避免互相等待
  perform 1 from pickup_dates where id in (o.pickup_date_id, p_new_pickup_id) order by id for update;
  select * into v_new from pickup_dates where id = p_new_pickup_id;
  if not found or not v_new.active then raise exception 'E_DATE'; end if;
  if now() > order_deadline(v_new.date) then raise exception 'E_CUTOFF'; end if;
  if v_new.capacity is not null and v_new.booked + o.item_count > v_new.capacity then
    raise exception 'E_CAPACITY|%|%', v_new.date, greatest(v_new.capacity - v_new.booked, 0);
  end if;

  update pickup_dates set booked = greatest(booked - o.item_count, 0) where id = o.pickup_date_id;
  update pickup_dates set booked = booked + o.item_count where id = v_new.id;
  update orders set pickup_date_id = v_new.id, pickup_date = v_new.date, pickup_label = v_new.label,
                    pickup_changed_at = now()
   where id = o.id;
  return jsonb_build_object('pickup_date', v_new.date, 'pickup_label', v_new.label, 'pickup_label_en', v_new.label_en);
end $$;
grant execute on function customer_change_pickup(text, text, uuid) to anon, authenticated;
