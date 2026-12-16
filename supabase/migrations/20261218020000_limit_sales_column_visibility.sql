-- Let operational sales users read only non-financial sale metadata.
-- Financial totals remain available exclusively through permission-checked RPCs.
grant select (
  id,
  organization_id,
  location_id,
  customer_id,
  sale_number,
  status,
  sold_at,
  created_at
) on public.sales to authenticated;

comment on table public.sales is
  'Operational metadata is readable through limited column grants; financial columns are exposed only through permission-checked RPCs.';
