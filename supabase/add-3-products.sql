-- 新增 3 个产品（先用占位图，之后在后台上传真实照片）
-- 需要先运行过 002-english.sql
-- 只运行一次，运行两次会出现重复产品
-- stock 为 null = 不限量
with p as (
  insert into products (name, name_en, description, description_en, image_url, active, sort) values
    ('日式生吐司', 'Japanese Milk Bread (Nama Shokupan)',
     '不用烤也能直接吃的柔软生吐司，奶香浓郁。',
     'Soft, milky Japanese-style bread. Delicious even without toasting.', null, true, 10),
    ('香葱肉松吐司', 'Scallion Pork Floss Toast',
     '香葱和肉松的咸香组合。',
     'Savory scallion and pork floss.', null, true, 11),
    ('咸蛋黄肉松巴斯克', 'Salted Egg Yolk & Pork Floss Basque Cheesecake',
     '咸蛋黄配肉松的咸口巴斯克芝士蛋糕。',
     'A savory take on Basque cheesecake with salted egg yolk and pork floss.', null, true, 12)
  returning id, name
)
insert into variants (product_id, name, name_en, price, sale_price, stock, sort)
select id,
  case name when '咸蛋黄肉松巴斯克' then '2个装' else '' end,
  case name when '咸蛋黄肉松巴斯克' then '2 pcs' else '' end,
  case name
    when '日式生吐司'       then 6
    when '香葱肉松吐司'     then 8
    when '咸蛋黄肉松巴斯克' then 8
  end,
  null, null, 0
from p;
