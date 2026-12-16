-- Physical inventory counts are always whole article counts.
-- Historical before/difference values may remain fractional for audit purposes.
alter table public.inventory_stocktakes
  add constraint inventory_stocktakes_counted_quantity_whole_nonnegative_check
  check (counted_quantity >= 0 and counted_quantity = trunc(counted_quantity)) not valid;

alter table public.inventory_stocktakes
  validate constraint inventory_stocktakes_counted_quantity_whole_nonnegative_check;
