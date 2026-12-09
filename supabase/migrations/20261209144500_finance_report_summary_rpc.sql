-- DailyFlow Phase 3E: bounded, permission-checked financial reporting aggregates.
-- Cash receipts are reported from their respective ledgers without double-counting:
-- POS sale payments, invoice payments, and non-sales revenue are separate sources.

create or replace function public.get_finance_report_summary(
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
  sales_payment_count bigint,
  invoice_payment_count bigint,
  other_revenue_count bigint,
  expense_count bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'finance.read')
     or not private.has_permission(p_organization_id, 'sales.read')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null
     or p_end_date < p_start_date
     or p_end_date = date '9999-12-31'
     or p_end_date - p_start_date > 3660 then
    raise exception 'invalid_report_period' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.locations l
    where l.id = p_location_id
      and l.organization_id = p_organization_id
      and l.is_active = true
  ) then
    raise exception 'location_not_available' using errcode = '22023';
  end if;

  return query
  select
    coalesce((
      select sum(sp.amount_minor)::bigint
      from public.sale_payments sp
      where sp.organization_id = p_organization_id
        and sp.location_id = p_location_id
        and sp.status = 'confirmed'
        and sp.created_at >= p_start_date::timestamptz
        and sp.created_at < (p_end_date + 1)::timestamptz
    ), 0)::bigint,
    coalesce((
      select sum(ip.amount_minor)::bigint
      from public.invoice_payments ip
      where ip.organization_id = p_organization_id
        and ip.location_id = p_location_id
        and ip.received_at between p_start_date and p_end_date
    ), 0)::bigint,
    coalesce((
      select sum(r.amount_minor)::bigint
      from public.other_revenues r
      where r.organization_id = p_organization_id
        and r.location_id = p_location_id
        and r.revenue_date between p_start_date and p_end_date
    ), 0)::bigint,
    coalesce((
      select sum(e.amount_minor)::bigint
      from public.expenses e
      where e.organization_id = p_organization_id
        and e.location_id = p_location_id
        and e.expense_date between p_start_date and p_end_date
    ), 0)::bigint,
    (
      select count(*)::bigint
      from public.sale_payments sp
      where sp.organization_id = p_organization_id
        and sp.location_id = p_location_id
        and sp.status = 'confirmed'
        and sp.created_at >= p_start_date::timestamptz
        and sp.created_at < (p_end_date + 1)::timestamptz
    ),
    (
      select count(*)::bigint
      from public.invoice_payments ip
      where ip.organization_id = p_organization_id
        and ip.location_id = p_location_id
        and ip.received_at between p_start_date and p_end_date
    ),
    (
      select count(*)::bigint
      from public.other_revenues r
      where r.organization_id = p_organization_id
        and r.location_id = p_location_id
        and r.revenue_date between p_start_date and p_end_date
    ),
    (
      select count(*)::bigint
      from public.expenses e
      where e.organization_id = p_organization_id
        and e.location_id = p_location_id
        and e.expense_date between p_start_date and p_end_date
    );
end;
$function$;

revoke all on function public.get_finance_report_summary(uuid,uuid,date,date) from public, anon;
grant execute on function public.get_finance_report_summary(uuid,uuid,date,date) to authenticated, service_role;

comment on function public.get_finance_report_summary(uuid,uuid,date,date) is
  'Returns cash receipts and expense aggregates for one authorized establishment and bounded date range. Does not count unpaid invoices or duplicate POS sales.';
