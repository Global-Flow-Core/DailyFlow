-- Compute automatic goal progress without exposing raw finance or stock rows.
begin;

create or replace function public.get_goal_metric_progress(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid
)
returns numeric language plpgsql security definer set search_path=''
as $function$
declare
 v_goal public.goals%rowtype;
 v_timezone text;
 v_currency text;
 v_exponent integer;
 v_start timestamptz;
 v_end timestamptz;
 v_value numeric;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.read')
  or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 select * into v_goal from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id;
 if not found then raise exception 'goal_not_found' using errcode='P0002'; end if;
 if v_goal.goal_type='manual' then return v_goal.current_value; end if;
 if v_goal.goal_type='sales_count' then
  if not private.has_permission(p_organization_id,'sales.read') then raise exception 'sales_permission_required' using errcode='42501'; end if;
  select count(*)::numeric into v_value from public.sales s
   where s.organization_id=p_organization_id and s.location_id=p_location_id
    and s.status='completed' and s.sold_at >= v_goal.starts_on::timestamp at time zone 'UTC'
    and s.sold_at < (v_goal.due_on+1)::timestamp at time zone 'UTC';
  return coalesce(v_value,0);
 elsif v_goal.goal_type='sales_revenue' then
  if not private.has_permission(p_organization_id,'finance.read')
   or not private.has_permission(p_organization_id,'sales.read') then raise exception 'finance_permission_required' using errcode='42501'; end if;
  select o.base_currency,o.timezone into v_currency,v_timezone from public.organizations o where o.id=p_organization_id;
  v_exponent:=case when v_currency in ('XOF','XAF') then 0 else 2 end;
  if v_timezone is null then raise exception 'invalid_organization_timezone' using errcode='22023'; end if;
  v_start:=v_goal.starts_on::timestamp at time zone v_timezone;
  v_end:=(v_goal.due_on+1)::timestamp at time zone v_timezone;
  select coalesce(sum(s.total_minor),0)::numeric / power(10::numeric,v_exponent) into v_value
   from public.sales s where s.organization_id=p_organization_id and s.location_id=p_location_id
    and s.status='completed' and s.currency=v_currency and s.sold_at>=v_start and s.sold_at<v_end;
  return coalesce(v_value,0);
 elsif v_goal.goal_type='expense_limit' then
  if not private.has_permission(p_organization_id,'finance.read') then raise exception 'finance_permission_required' using errcode='42501'; end if;
  select o.base_currency into v_currency from public.organizations o where o.id=p_organization_id;
  v_exponent:=case when v_currency in ('XOF','XAF') then 0 else 2 end;
  select coalesce(sum(e.amount_minor),0)::numeric / power(10::numeric,v_exponent) into v_value
   from public.expenses e where e.organization_id=p_organization_id and e.location_id=p_location_id
    and e.currency=v_currency and e.expense_date between v_goal.starts_on and v_goal.due_on;
  return coalesce(v_value,0);
 elsif v_goal.goal_type='stock_quantity' then
  if not private.has_permission(p_organization_id,'stock.read') then raise exception 'stock_permission_required' using errcode='42501'; end if;
  select coalesce(sum(greatest(il.quantity_on_hand-il.quantity_reserved,0)),0)::numeric into v_value
   from public.inventory_levels il where il.organization_id=p_organization_id and il.location_id=p_location_id
    and il.product_id=v_goal.product_id;
  return coalesce(v_value,0);
 end if;
 raise exception 'unsupported_goal_type' using errcode='22023';
end;
$function$;

revoke all on function public.get_goal_metric_progress(uuid,uuid,uuid) from public,anon;
grant execute on function public.get_goal_metric_progress(uuid,uuid,uuid) to authenticated,service_role;

commit;
