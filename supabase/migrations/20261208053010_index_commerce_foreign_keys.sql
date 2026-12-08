create index product_categories_created_by_idx on public.product_categories (created_by) where created_by is not null;
create index products_created_by_idx on public.products (created_by) where created_by is not null;
create index customers_created_by_idx on public.customers (created_by) where created_by is not null;
create index suppliers_created_by_idx on public.suppliers (created_by) where created_by is not null;
create index sales_created_by_idx on public.sales (created_by) where created_by is not null;
create index inventory_movements_created_by_idx on public.inventory_movements (created_by) where created_by is not null;
create index sale_items_org_location_sale_idx on public.sale_items (organization_id, location_id, sale_id);
