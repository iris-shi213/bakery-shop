-- Multiple photos per product.
-- images = [{"url": "...", "x": 50, "y": 50}, ...]; the first one is the cover.
-- image_url / image_focus_x / image_focus_y keep mirroring the cover for older code.
-- Run once before merging (safe to run again).
alter table products add column if not exists images jsonb not null default '[]'::jsonb;

update products
   set images = jsonb_build_array(jsonb_build_object('url', image_url, 'x', image_focus_x, 'y', image_focus_y))
 where image_url is not null and image_url <> '' and images = '[]'::jsonb;
