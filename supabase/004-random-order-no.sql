-- 订单号改成随机 6 位数字，合并 PR 之前运行一次（重复运行也没关系）
-- 已经下过的订单保留原来的订单号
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
