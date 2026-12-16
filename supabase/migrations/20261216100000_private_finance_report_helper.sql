-- Keep the public reporting endpoint SECURITY INVOKER.
-- The private helper retains the authorization checks and privileged aggregation.
alter function public.get_finance_report_summary(uuid,uuid,date,date) set schema private;
alter function private.get_finance_report_summary(uuid,uuid,date,date) rename to get_finance_report_summary_internal;

revoke all on function private.get_finance_report_summary_internal(uuid,uuid,date,date) from public, anon;
grant execute on function private.get_finance_report_summary_internal(uuid,uuid,date,date) to authenticated, service_role;

create function public.get_finance_report_summary(
  p_organization_id uuid,
  p_location_id uuid,
  p_start_date date,
  p_end_date date
)
returns table (
  sales_received_minor bigint,
  invoice_received_minor bigint,
  other_revenue_minor bigint,
  expenses_minor bigint,
  invoice_refunds_minor bigint,
  sales_payment_count bigint,
  invoice_payment_count bigint,
  other_revenue_count bigint,
  expense_count bigint,
  invoice_refund_count bigint
)
language sql
security invoker
set search_path = ''
as $function$
  select *
  from private.get_finance_report_summary_internal(
    p_organization_id,
    p_location_id,
    p_start_date,
    p_end_date
  );
$function$;

revoke all on function public.get_finance_report_summary(uuid,uuid,date,date) from public, anon;
grant execute on function public.get_finance_report_summary(uuid,uuid,date,date) to authenticated, service_role;

comment on function public.get_finance_report_summary(uuid,uuid,date,date) is
  'SECURITY INVOKER API wrapper; delegates to a private helper that validates identity, finance.read, sales.read, date bounds and accessible locations.';
