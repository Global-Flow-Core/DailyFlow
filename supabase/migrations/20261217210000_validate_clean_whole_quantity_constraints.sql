-- Validate whole-item constraints where existing data is already clean.
-- Legacy fractional on-hand balances and movement history remain NOT VALID until safely reconciled.
alter table public.sale_items validate constraint sale_items_quantity_whole_positive_check;
alter table public.inventory_transfers validate constraint inventory_transfers_quantity_whole_positive_check;
alter table public.inventory_levels validate constraint inventory_levels_quantity_reserved_whole_check;
alter table public.products validate constraint products_low_stock_threshold_whole_nonnegative_check;
