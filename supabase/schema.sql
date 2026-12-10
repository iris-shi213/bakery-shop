-- =========================================================
-- 烘焙小店 数据库结构（在 Supabase 的 SQL Editor 里整段运行一次，然后再运行 002-english.sql）
-- =========================================================
create extension if not exists pgcrypto;

-- ---------- 表 ----------
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  shop_name text not null default '我的烘焙小店',
  intro text not null default '',
  notice text not null default '',
  payment_info text not null default '',
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict do nothing;

-- 管理员邮箱名单（只有这里的邮箱登录后能进后台）
create table if not exists admins (
  email text primary key
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  image_url text,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- 规格：每个产品至少一个（例如“6寸”“8寸”，或只有一个“标准”）
-- stock 为空 = 不限量；sale_price 为空 = 没有活动价
create table if not exists variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  name text not null default '',
  price numeric(10,2) not null check (price >= 0),
  sale_price numeric(10,2) check (sale_price >= 0),
  stock int check (stock >= 0),
  sort int not null default 0
);
create index if not exists variants_product_idx on variants(product_id);

-- 取货日期：capacity 为空 = 不限量（按“件数”算，所有产品合计）
create table if not exists pickup_dates (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  label text not null default '',
  capacity int check (capacity >= 0),
  booked int not null default 0,
  active boolean not null default true
);

create sequence if not exists order_seq start 1001;

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_no text unique not null,
  customer_name text not null,
  contact text not null,
  note text not null default '',
  pickup_date_id uuid references pickup_dates(id) on delete set null,
  pickup_date date,
  pickup_label text not null default '',
  total numeric(10,2) not null default 0,
  item_count int not null default 0,
  status text not null default 'pending'
    check (status in ('pending','paid','done','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  variant_id uuid references variants(id) on delete set null,
  product_name text not null,
  variant_name text not null default '',
  unit_price numeric(10,2) not null,
  qty int not null check (qty > 0)
);
create index if not exists order_items_order_idx on order_items(order_id);

-- ---------- 权限 ----------
-- 先给网页接口开表访问权限，再用下面的 RLS 规则限制谁能看/改什么
grant usage on schema public to anon, authenticated;
grant select on settings, products, variants, pickup_dates to anon;
grant select, insert, update, delete on settings, products, variants, pickup_dates, orders, order_items to authenticated;
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

alter table settings     enable row level security;
alter table admins       enable row level security;
alter table products     enable row level security;
alter table variants     enable row level security;
alter table pickup_dates enable row level security;
alter table orders       enable row level security;
alter table order_items  enable row level security;

-- 店铺设置：所有人可看，管理员可改
create policy "settings read"  on settings for select using (true);
create policy "settings admin" on settings for all using (is_admin()) with check (is_admin());

-- 产品：顾客只看到上架的，管理员看全部
create policy "products read"  on products for select using (active or is_admin());
create policy "products admin" on products for all using (is_admin()) with check (is_admin());

create policy "variants read" on variants for select using (
  is_admin() or exists (select 1 from products p where p.id = product_id and p.active)
);
create policy "variants admin" on variants for all using (is_admin()) with check (is_admin());

create policy "pickup read"  on pickup_dates for select using (active or is_admin());
create policy "pickup admin" on pickup_dates for all using (is_admin()) with check (is_admin());

-- 订单：只有管理员能看。顾客只能通过 place_order 下单
create policy "orders admin"      on orders      for all using (is_admin()) with check (is_admin());
create policy "order_items admin" on order_items for all using (is_admin()) with check (is_admin());
-- admins 表不加任何 policy = 网页上谁都读不到

-- ---------- 下单（服务器端算价、扣库存、扣当天名额，一步完成） ----------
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
  v_label text;
  v_today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_contact), '') = '' then
    raise exception '请填写称呼和联系方式';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception '购物车是空的';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception '一次下单的商品太多了';
  end if;

  select * into v_pick from pickup_dates where id = p_pickup_id for update;
  if not found or not v_pick.active or v_pick.date < v_today then
    raise exception '这个取货日期已经不能选了，请重新选择';
  end if;

  v_no := nextval('order_seq')::text;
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
      raise exception '数量不正确';
    end if;
    select * into v_var from variants where id = r.vid for update;
    if not found then
      raise exception '有商品已经下架了，请刷新页面';
    end if;
    select * into v_prod from products where id = v_var.product_id;
    v_label := v_prod.name || case when v_var.name <> '' then ' · ' || v_var.name else '' end;
    if not v_prod.active then
      raise exception '「%」已经下架了', v_label;
    end if;
    if v_var.stock is not null and v_var.stock < r.q then
      if v_var.stock = 0 then
        raise exception '「%」刚刚卖完了', v_label;
      end if;
      raise exception '「%」只剩 % 份了', v_label, v_var.stock;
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
    raise exception '% 这天只剩 % 份名额了', to_char(v_pick.date, 'MM/DD'),
      greatest(v_pick.capacity - v_pick.booked, 0);
  end if;
  update pickup_dates set booked = booked + v_count where id = v_pick.id;
  update orders set total = v_total, item_count = v_count where id = v_order_id;

  return jsonb_build_object('order_no', v_no, 'total', v_total,
                            'pickup_date', v_pick.date, 'pickup_label', v_pick.label);
end $$;

grant execute on function place_order(text, text, text, uuid, jsonb) to anon, authenticated;

-- ---------- 改订单状态（取消时自动退回库存和名额） ----------
create or replace function set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  r record;
begin
  if not is_admin() then raise exception '没有权限'; end if;
  if p_status not in ('pending','paid','done','cancelled') then raise exception '状态不正确'; end if;
  select * into o from orders where id = p_order for update;
  if not found then raise exception '订单不存在'; end if;
  if o.status = 'cancelled' and p_status <> 'cancelled' then
    raise exception '已取消的订单不能恢复，请让客户重新下单';
  end if;
  if p_status = 'cancelled' and o.status <> 'cancelled' then
    for r in select variant_id, qty from order_items where order_id = o.id and variant_id is not null loop
      update variants set stock = stock + r.qty where id = r.variant_id and stock is not null;
    end loop;
    update pickup_dates set booked = greatest(booked - o.item_count, 0) where id = o.pickup_date_id;
  end if;
  update orders set status = p_status where id = o.id;
end $$;

-- ---------- 图片存储 ----------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "images admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());
create policy "images admin update" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
create policy "images admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- ---------- 最后一步：把下面的邮箱换成你自己的，再运行 ----------
-- insert into admins (email) values ('你的邮箱@example.com');
