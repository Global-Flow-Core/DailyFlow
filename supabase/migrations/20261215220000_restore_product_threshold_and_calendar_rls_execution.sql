-- Restore the operational read access required by the product, stock, and calendar pages.
begin;

-- low_stock_threshold is operational inventory metadata, not a financial column.
-- It is selected by both the product catalogue and stock pages.
grant select (low_stock_threshold)
  on public.products
  to authenticated;

-- This SECURITY DEFINER helper is called by calendar_events and
-- calendar_notifications RLS policies. It must be executable by the
-- authenticated role for those policies to evaluate successfully.
-- The private schema is not exposed through the Supabase Data API.
grant execute on function private.is_active_org_member(uuid, uuid)
  to authenticated;

commit;
