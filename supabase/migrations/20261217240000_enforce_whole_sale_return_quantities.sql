-- Returned stock items are physical units and must also use whole counts.
alter table public.sale_return_items
  add constraint sale_return_items_quantity_whole_positive_check
  check (quantity > 0 and quantity = trunc(quantity)) not valid;

alter table public.sale_return_items
  validate constraint sale_return_items_quantity_whole_positive_check;
