drop function public.get_finance_report_summary(uuid,uuid,date,date);
drop function private.get_finance_report_summary_internal(uuid,uuid,date,date);

create function private.get_finance_report_summary_internal(
  p_organization_id uuid,p_location_id uuid,p_start_date date,p_end_date date
)
returns table (
  sales_received_minor bigint,invoice_received_minor bigint,other_revenue_minor bigint,
  expenses_minor bigint,sale_refunds_minor bigint,invoice_refunds_minor bigint,
  sales_payment_count bigint,invoice_payment_count bigint,other_revenue_count bigint,
  expense_count bigint,sale_refund_count bigint,invoice_refund_count bigint
)
language plpgsql security definer set search_path=''
as $function$
declare v_timezone text; v_start timestamptz; v_end timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.read')
     or not private.has_permission(p_organization_id,'sales.read') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_start_date is null or p_end_date is null or p_end_date<p_start_date
     or p_end_date=date '9999-12-31' or p_end_date-p_start_date>3660 then
    raise exception 'invalid_report_period' using errcode='22023';
  end if;
  select o.timezone into v_timezone from public.organizations o where o.id=p_organization_id;
  if v_timezone is null or not exists(select 1 from pg_timezone_names z where z.name=v_timezone) then
    raise exception 'invalid_organization_timezone' using errcode='22023';
  end if;
  v_start:=p_start_date::timestamp at time zone v_timezone;
  v_end:=(p_end_date+1)::timestamp at time zone v_timezone;
  if not exists(select 1 from public.locations l where l.organization_id=p_organization_id
    and l.is_active=true and (p_location_id is null or l.id=p_location_id)
    and private.can_access_location(l.id)) then
    raise exception 'location_not_available' using errcode='42501';
  end if;
  return query
  with accessible_locations as materialized (
    select l.id from public.locations l where l.organization_id=p_organization_id
      and l.is_active=true and (p_location_id is null or l.id=p_location_id)
      and private.can_access_location(l.id)
  )
  select
    coalesce((select sum(sp.amount_minor)::bigint from public.sale_payments sp where sp.organization_id=p_organization_id and sp.location_id in (select al.id from accessible_locations al) and sp.status='confirmed' and sp.created_at>=v_start and sp.created_at<v_end),0)::bigint,
    coalesce((select sum(ip.amount_minor)::bigint from public.invoice_payments ip where ip.organization_id=p_organization_id and ip.location_id in (select al.id from accessible_locations al) and ip.received_at between p_start_date and p_end_date),0)::bigint,
    coalesce((select sum(r.amount_minor)::bigint from public.other_revenues r where r.organization_id=p_organization_id and r.location_id in (select al.id from accessible_locations al) and r.revenue_date between p_start_date and p_end_date),0)::bigint,
    coalesce((select sum(e.amount_minor)::bigint from public.expenses e where e.organization_id=p_organization_id and e.location_id in (select al.id from accessible_locations al) and e.expense_date between p_start_date and p_end_date),0)::bigint,
    coalesce((select sum(sr.refund_amount_minor)::bigint from public.sale_returns sr where sr.organization_id=p_organization_id and sr.location_id in (select al.id from accessible_locations al) and sr.refund_amount_minor>0 and sr.created_at>=v_start and sr.created_at<v_end),0)::bigint,
    coalesce((select sum(ir.amount_minor)::bigint from public.invoice_refunds ir where ir.organization_id=p_organization_id and ir.location_id in (select al.id from accessible_locations al) and ir.refunded_at between p_start_date and p_end_date),0)::bigint,
    (select count(*)::bigint from public.sale_payments sp where sp.organization_id=p_organization_id and sp.location_id in (select al.id from accessible_locations al) and sp.status='confirmed' and sp.created_at>=v_start and sp.created_at<v_end),
    (select count(*)::bigint from public.invoice_payments ip where ip.organization_id=p_organization_id and ip.location_id in (select al.id from accessible_locations al) and ip.received_at between p_start_date and p_end_date),
    (select count(*)::bigint from public.other_revenues r where r.organization_id=p_organization_id and r.location_id in (select al.id from accessible_locations al) and r.revenue_date between p_start_date and p_end_date),
    (select count(*)::bigint from public.expenses e where e.organization_id=p_organization_id and e.location_id in (select al.id from accessible_locations al) and e.expense_date between p_start_date and p_end_date),
    (select count(*)::bigint from public.sale_returns sr where sr.organization_id=p_organization_id and sr.location_id in (select al.id from accessible_locations al) and sr.refund_amount_minor>0 and sr.created_at>=v_start and sr.created_at<v_end),
    (select count(*)::bigint from public.invoice_refunds ir where ir.organization_id=p_organization_id and ir.location_id in (select al.id from accessible_locations al) and ir.refunded_at between p_start_date and p_end_date);
end;
$function$;
revoke all on function private.get_finance_report_summary_internal(uuid,uuid,date,date) from public,anon;
grant execute on function private.get_finance_report_summary_internal(uuid,uuid,date,date) to authenticated,service_role;

create function public.get_finance_report_summary(
  p_organization_id uuid,p_location_id uuid,p_start_date date,p_end_date date
)
returns table (
  sales_received_minor bigint,invoice_received_minor bigint,other_revenue_minor bigint,
  expenses_minor bigint,sale_refunds_minor bigint,invoice_refunds_minor bigint,
  sales_payment_count bigint,invoice_payment_count bigint,other_revenue_count bigint,
  expense_count bigint,sale_refund_count bigint,invoice_refund_count bigint
)
language sql security invoker set search_path=''
as $function$ select * from private.get_finance_report_summary_internal(p_organization_id,p_location_id,p_start_date,p_end_date); $function$;
revoke all on function public.get_finance_report_summary(uuid,uuid,date,date) from public,anon;
grant execute on function public.get_finance_report_summary(uuid,uuid,date,date) to authenticated,service_role;
comment on function public.get_finance_report_summary(uuid,uuid,date,date) is
  'SECURITY INVOKER wrapper for cash-flow reporting; includes sales and invoice refunds as outflows.';
