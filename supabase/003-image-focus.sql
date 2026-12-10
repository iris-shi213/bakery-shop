-- 图片焦点：后台点选照片的中心位置，顾客页按这个位置裁切
-- 合并 PR 之前运行一次（重复运行也没关系）
alter table products add column if not exists image_focus_x smallint not null default 50
  check (image_focus_x between 0 and 100);
alter table products add column if not exists image_focus_y smallint not null default 50
  check (image_focus_y between 0 and 100);

-- 之前网站统一把图片往下偏 70%，已有照片的产品保留这个效果，之后可以在后台改
update products set image_focus_y = 70
  where image_url is not null and image_focus_x = 50 and image_focus_y = 50;
