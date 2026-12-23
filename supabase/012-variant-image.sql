-- 012: 每个规格可以选一张自己的照片（比如 450g 长条吐司 / 250g 方形吐司）
-- Each option (variant) can point at one of its product's photos. image_url is the URL of that
-- photo (one of products.images); empty means "use the product's cover photo".
-- The shop reads variants with select *, so no other change is needed in the database.
-- Safe to run more than once. Run it in the Supabase SQL Editor.
alter table variants add column if not exists image_url text;
