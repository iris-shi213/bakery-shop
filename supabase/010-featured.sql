-- "Featured" products: shown in the rotating banner at the top of the shop page.
-- banner_image is the photo used in the banner: {"url": "...", "x": 50, "y": 50} (x/y = focus point in %).
-- Run once before merging (safe to run again).
alter table products add column if not exists featured boolean not null default false;
alter table products add column if not exists banner_image jsonb;
