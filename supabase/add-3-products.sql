-- 新增 3 个产品（先用占位图，之后在后台上传真实照片）
-- stock 为 null = 不限量；想限量就把 null 换成数字
with p as (
  insert into products (name, description, image_url, active, sort) values
    ('日式生吐司',       '不用烤也能直接吃的柔软生吐司，奶香浓郁。', null, true, 10),
    ('香葱肉松吐司',     '香葱和肉松的咸香组合。',                 null, true, 11),
    ('咸蛋黄肉松巴斯克', '咸蛋黄配肉松的咸口巴斯克芝士蛋糕。',     null, true, 12)
  returning id, name
)
insert into variants (product_id, name, price, sale_price, stock, sort)
select id,
  case name when '咸蛋黄肉松巴斯克' then '2个装' else '' end,
  case name
    when '日式生吐司'       then 6
    when '香葱肉松吐司'     then 8
    when '咸蛋黄肉松巴斯克' then 8
  end,
  null, null, 0
from p;
