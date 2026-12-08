revoke all on public.product_categories, public.products, public.customers,
  public.suppliers, public.sales, public.sale_items, public.inventory_levels,
  public.inventory_movements from authenticated, anon, public;

grant select, insert, update on public.product_categories, public.products,
  public.customers, public.suppliers to authenticated;
grant select, insert, update on public.sales to authenticated;
grant select, insert, update, delete on public.sale_items to authenticated;
grant select on public.inventory_levels, public.inventory_movements to authenticated;
