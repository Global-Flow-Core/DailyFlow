-- Align category RLS with the granular permissions used by the application.
drop policy if exists product_categories_select on public.product_categories;
drop policy if exists product_categories_insert on public.product_categories;
drop policy if exists product_categories_update on public.product_categories;

create policy product_categories_select
  on public.product_categories
  for select
  to authenticated
  using (private.has_permission(organization_id, 'categories.read'));

create policy product_categories_insert
  on public.product_categories
  for insert
  to authenticated
  with check (private.has_permission(organization_id, 'categories.manage'));

create policy product_categories_update
  on public.product_categories
  for update
  to authenticated
  using (private.has_permission(organization_id, 'categories.manage'))
  with check (private.has_permission(organization_id, 'categories.manage'));

comment on policy product_categories_select on public.product_categories
  is 'Category visibility follows the categories.read permission.';
comment on policy product_categories_insert on public.product_categories
  is 'Category creation follows the categories.manage permission.';
comment on policy product_categories_update on public.product_categories
  is 'Category updates follow the categories.manage permission.';
