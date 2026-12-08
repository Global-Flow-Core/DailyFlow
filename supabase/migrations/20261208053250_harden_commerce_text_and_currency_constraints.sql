drop index if exists public.product_categories_org_name_lower_uidx;
create unique index product_categories_org_name_lower_uidx
  on public.product_categories (organization_id, lower(trim(name)));

drop index if exists public.products_org_sku_uidx;
create unique index products_org_sku_uidx
  on public.products (organization_id, lower(trim(sku)))
  where sku is not null and length(trim(sku)) > 0;

drop index if exists public.products_org_barcode_uidx;
create unique index products_org_barcode_uidx
  on public.products (organization_id, lower(trim(barcode)))
  where barcode is not null and length(trim(barcode)) > 0;

alter table public.customers
  add constraint customers_country_code_format
  check (country_code is null or country_code ~ '^[A-Z]{2}$');
alter table public.suppliers
  add constraint suppliers_country_code_format
  check (country_code is null or country_code ~ '^[A-Z]{2}$');
alter table public.sales
  add constraint sales_currency_format
  check (currency ~ '^[A-Z]{3}$');
alter table public.inventory_movements
  add constraint inventory_movements_note_length
  check (note is null or length(note) <= 1000);
alter table public.inventory_movements
  add constraint inventory_movements_reference_type_length
  check (reference_type is null or length(reference_type) <= 50);
