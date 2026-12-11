-- "Featured" products: shown in the rotating banner at the top of the shop page.
-- Run once before merging (safe to run again).
alter table products add column if not exists featured boolean not null default false;
