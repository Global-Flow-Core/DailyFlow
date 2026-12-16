-- Keep the exposed RPC invoker-only; move privileged aggregation into the non-exposed private schema.
begin;

create or replace function private.get_goal_performance_history_internal(
  p_organization_id uuid,
  p_location_id uuid,
  p_user_id uuid,
  p_from_date date,
  p_to_date date
)
returns table(
  snapshot_date date,
  assigned_goals bigint,
  completed_goals bigint,
  completion_rate numeric,
  average_progress numeric
)
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if p_from_date is null or p_to_date is null or p_from_date>p_to_date
    or p_to_date>current_date then
    raise exception 'invalid_period' using errcode='22023';
  end if;
  if not private.can_access_location(p_location_id)
    or not private.has_permission(p_organization_id,'goals.read') then
    raise exception 'forbidden' using errcode='42501';
  end if;

  v_user_id:=coalesce(p_user_id,(select auth.uid()));
  if v_user_id<>(select auth.uid())
    and not private.has_permission(p_organization_id,'goals.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if not exists(
    select 1 from public.organization_members om
    where om.organization_id=p_organization_id and om.user_id=v_user_id and om.status='active'
  ) then
    raise exception 'member_not_active' using errcode='22023';
  end if;
  if not private.member_can_access_location(p_organization_id,v_user_id,p_location_id) then
    raise exception 'member_location_forbidden' using errcode='42501';
  end if;

  return query
  select s.snapshot_date,count(*)::bigint,
    count(*) filter(where s.status='completed')::bigint,
    case when count(*)=0 then 0
      else round(count(*) filter(where s.status='completed')::numeric/count(*)*100,1) end,
    round(avg(case when s.goal_type='expense_limit' then null
      else least(100,greatest(0,s.current_value/nullif(s.target_value,0)*100)) end),1)
  from public.goal_performance_snapshots s
  where s.organization_id=p_organization_id and s.location_id=p_location_id
    and s.user_id=v_user_id and s.snapshot_date between p_from_date and p_to_date
    and private.member_has_permission(p_organization_id,v_user_id,'goals.read')
    and (s.goal_type not in ('sales_count','sales_revenue') or private.member_has_permission(p_organization_id,v_user_id,'sales.read'))
    and (s.goal_type not in ('sales_revenue','expense_limit') or private.member_has_permission(p_organization_id,v_user_id,'finance.read'))
    and (s.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,v_user_id,'stock.read'))
  group by s.snapshot_date
  order by s.snapshot_date;
end;
$function$;

revoke all on function private.get_goal_performance_history_internal(uuid,uuid,uuid,date,date) from public,anon;
grant execute on function private.get_goal_performance_history_internal(uuid,uuid,uuid,date,date) to authenticated,service_role;

create or replace function public.get_goal_performance_history(
  p_organization_id uuid,
  p_location_id uuid,
  p_user_id uuid,
  p_from_date date,
  p_to_date date
)
returns table(
  snapshot_date date,
  assigned_goals bigint,
  completed_goals bigint,
  completion_rate numeric,
  average_progress numeric
)
language sql
stable
security invoker
set search_path=''
as $function$
  select * from private.get_goal_performance_history_internal(
    p_organization_id,p_location_id,p_user_id,p_from_date,p_to_date
  );
$function$;

revoke all on function public.get_goal_performance_history(uuid,uuid,uuid,date,date) from public,anon;
grant execute on function public.get_goal_performance_history(uuid,uuid,uuid,date,date) to authenticated,service_role;

commit;
