-- Per-product eating & storage instructions, shown to customers after they order.
-- Run once before merging (safe to run again).
alter table products add column if not exists care text not null default '';
alter table products add column if not exists care_en text not null default '';
