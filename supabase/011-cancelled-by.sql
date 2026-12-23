-- 011: 顾客的「我的订单」能看出订单是谁取消的
-- Lets the customer page tell "店主已取消" (cancelled in the admin) apart from a customer's own cancel.
-- customer_cancel_order (006) already sets orders.cancelled_by = 'customer'; any other cancelled order
-- was cancelled by the owner in the admin, so lookup_order reports it as 'owner'.
-- Safe to run more than once (create or replace). Run it in the Supabase SQL Editor.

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
    -- who cancelled: 'customer' (customer_cancel_order marks it) or 'owner' (anything else, i.e. the admin)
    'cancelled_by', case when o.status = 'cancelled' then coalesce(o.cancelled_by, 'owner') end,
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
