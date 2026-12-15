alter table public.products
  add column if not exists low_stock_threshold numeric(14,3) not null default 0
  check (low_stock_threshold >= 0);

grant update (low_stock_threshold) on public.products to authenticated;

create index if not exists products_org_low_stock_idx
  on public.products (organization_id, low_stock_threshold)
  where track_inventory = true and is_active = true;
