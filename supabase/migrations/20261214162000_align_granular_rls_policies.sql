-- Align table-level RLS policies with the granular permission catalogue.
-- RLS protects rows, not individual columns. Sensitive financial columns remain
-- a separate API-hardening task and are documented as an activation blocker.
begin;

-- Product catalogue
drop policy if exists products_select on public.products;
create policy products_select
  on public.products for select to authenticated
  using (private.has_permission(organization_id, 'products.read'));

drop policy if exists products_insert on public.products;
create policy products_insert
  on public.products for insert to authenticated
  with check (private.has_permission(organization_id, 'products.manage'));

drop policy if exists products_update on public.products;
create policy products_update
  on public.products for update to authenticated
  using (private.has_permission(organization_id, 'products.manage'))
  with check (private.has_permission(organization_id, 'products.manage'));

-- Customer and supplier records
drop policy if exists customers_select on public.customers;
create policy customers_select
  on public.customers for select to authenticated
  using (private.has_permission(organization_id, 'customers.read'));

drop policy if exists customers_insert on public.customers;
create policy customers_insert
  on public.customers for insert to authenticated
  with check (private.has_permission(organization_id, 'customers.manage'));

drop policy if exists customers_update on public.customers;
create policy customers_update
  on public.customers for update to authenticated
  using (private.has_permission(organization_id, 'customers.manage'))
  with check (private.has_permission(organization_id, 'customers.manage'));

drop policy if exists suppliers_select on public.suppliers;
create policy suppliers_select
  on public.suppliers for select to authenticated
  using (private.has_permission(organization_id, 'suppliers.read'));

drop policy if exists suppliers_insert on public.suppliers;
create policy suppliers_insert
  on public.suppliers for insert to authenticated
  with check (private.has_permission(organization_id, 'suppliers.manage'));

drop policy if exists suppliers_update on public.suppliers;
create policy suppliers_update
  on public.suppliers for update to authenticated
  using (private.has_permission(organization_id, 'suppliers.manage'))
  with check (private.has_permission(organization_id, 'suppliers.manage'));

-- Stock levels and movements
drop policy if exists inventory_levels_select on public.inventory_levels;
create policy inventory_levels_select
  on public.inventory_levels for select to authenticated
  using (
    private.has_permission(organization_id, 'stock.read')
    and private.can_access_location(location_id)
  );

drop policy if exists inventory_movements_select on public.inventory_movements;
create policy inventory_movements_select
  on public.inventory_movements for select to authenticated
  using (
    private.has_permission(organization_id, 'stock.read')
    and private.can_access_location(location_id)
  );

-- Financial records stay owner-only by default through finances.read.
drop policy if exists expenses_select on public.expenses;
create policy expenses_select
  on public.expenses for select to authenticated
  using (
    private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

drop policy if exists other_revenues_select on public.other_revenues;
create policy other_revenues_select
  on public.other_revenues for select to authenticated
  using (
    private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

drop policy if exists budgets_select on public.budgets;
create policy budgets_select
  on public.budgets for select to authenticated
  using (
    private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

drop policy if exists invoices_select on public.invoices;
create policy invoices_select
  on public.invoices for select to authenticated
  using (
    private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

drop policy if exists invoice_items_select on public.invoice_items;
create policy invoice_items_select
  on public.invoice_items for select to authenticated
  using (
    private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

drop policy if exists invoice_payments_select on public.invoice_payments;
create policy invoice_payments_select
  on public.invoice_payments for select to authenticated
  using (
    private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

-- Full sale line/payment rows contain prices, totals and payment details.
-- Until operational-safe RPC projections exist, only finance-authorized users
-- may read these underlying records.
drop policy if exists sale_items_select on public.sale_items;
create policy sale_items_select
  on public.sale_items for select to authenticated
  using (
    private.has_permission(organization_id, 'sales.read')
    and private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

drop policy if exists sale_payments_select on public.sale_payments;
create policy sale_payments_select
  on public.sale_payments for select to authenticated
  using (
    private.has_permission(organization_id, 'sales.read')
    and private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

commit;
