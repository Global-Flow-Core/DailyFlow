-- Add permission-aware comparisons for collective teams and accessible establishments.
begin;

create or replace function private.get_goal_team_performance_period_internal(
  p_organization_id uuid,
  p_location_id uuid,
  p_from_date date,
  p_to_date date,
  p_limit integer default 20
)
returns table(
  team_id uuid,
  team_name text,
  member_count bigint,
  assigned_goals bigint,
  completed_goals bigint,
  completion_rate numeric
)
language plpgsql
stable
security definer
set search_path=''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'goals.manage')
    or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_limit is null or p_limit<1 or p_limit>50 then
    raise exception 'invalid_limit' using errcode='22023';
  end if;
  if p_from_date is null or p_to_date is null or p_from_date>p_to_date or p_to_date>current_date then
    raise exception 'invalid_period' using errcode='22023';
  end if;

  return query
  with visible_goals as (
    select g.id,g.status,g.goal_type
    from public.goals g
    where g.organization_id=p_organization_id and g.location_id=p_location_id
      and g.status in ('active','completed')
      and (g.goal_type='manual'
        or (g.goal_type='sales_count' and private.has_permission(p_organization_id,'sales.read'))
        or (g.goal_type='sales_revenue' and private.has_permission(p_organization_id,'sales.read') and private.has_permission(p_organization_id,'finance.read'))
        or (g.goal_type='expense_limit' and private.has_permission(p_organization_id,'finance.read'))
        or (g.goal_type='stock_quantity' and private.has_permission(p_organization_id,'stock.read')))
  ),
  team_assignments as (
    select ta.id,ta.team_id,ta.goal_id
    from public.goal_team_assignments ta
    join visible_goals g on g.id=ta.goal_id
    where ta.organization_id=p_organization_id and ta.location_id=p_location_id
      and (ta.created_at at time zone 'UTC')::date between p_from_date and p_to_date
  ),
  eligible_members as (
    select ta.team_id,ta.goal_id,tam.user_id,g.status,g.goal_type
    from team_assignments ta
    join public.goal_team_assignment_members tam
      on tam.team_assignment_id=ta.id and tam.organization_id=p_organization_id
    join visible_goals g on g.id=ta.goal_id
    join public.organization_members om
      on om.organization_id=p_organization_id and om.user_id=tam.user_id and om.status='active'
    where private.member_can_access_location(p_organization_id,tam.user_id,p_location_id)
      and private.member_has_permission(p_organization_id,tam.user_id,'goals.read')
      and (g.goal_type<>'sales_count' or private.member_has_permission(p_organization_id,tam.user_id,'sales.read'))
      and (g.goal_type<>'sales_revenue' or (private.member_has_permission(p_organization_id,tam.user_id,'sales.read') and private.member_has_permission(p_organization_id,tam.user_id,'finance.read')))
      and (g.goal_type<>'expense_limit' or private.member_has_permission(p_organization_id,tam.user_id,'finance.read'))
      and (g.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,tam.user_id,'stock.read'))
  ),
  team_goals as (
    select em.team_id,em.goal_id,max(em.status) as status
    from eligible_members em
    group by em.team_id,em.goal_id
  ),
  team_members as (
    select em.team_id,count(distinct em.user_id)::bigint as member_count
    from eligible_members em
    group by em.team_id
  ),
  stats as (
    select tg.team_id,count(*)::bigint as assigned_goals,
      count(*) filter(where tg.status='completed')::bigint as completed_goals
    from team_goals tg
    group by tg.team_id
  )
  select t.id,t.name,coalesce(tm.member_count,0),coalesce(s.assigned_goals,0),coalesce(s.completed_goals,0),
    case when coalesce(s.assigned_goals,0)=0 then 0
      else round(coalesce(s.completed_goals,0)::numeric/s.assigned_goals*100,1) end
  from stats s
  join public.goal_teams t on t.id=s.team_id and t.organization_id=p_organization_id
  left join team_members tm on tm.team_id=t.id
  order by coalesce(s.completed_goals,0) desc,
    case when coalesce(s.assigned_goals,0)=0 then 0 else s.completed_goals::numeric/s.assigned_goals end desc,
    t.name asc
  limit p_limit;
end;
$function$;

revoke all on function private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer) from public,anon;
grant execute on function private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer) to authenticated,service_role;

create or replace function public.get_goal_team_performance_period(
  p_organization_id uuid,
  p_location_id uuid,
  p_from_date date,
  p_to_date date,
  p_limit integer default 20
)
returns table(
  team_id uuid,
  team_name text,
  member_count bigint,
  assigned_goals bigint,
  completed_goals bigint,
  completion_rate numeric
)
language sql
stable
security invoker
set search_path=''
as $function$
  select * from private.get_goal_team_performance_period_internal(
    p_organization_id,p_location_id,p_from_date,p_to_date,p_limit
  );
$function$;

revoke all on function public.get_goal_team_performance_period(uuid,uuid,date,date,integer) from public,anon;
grant execute on function public.get_goal_team_performance_period(uuid,uuid,date,date,integer) to authenticated,service_role;

create or replace function private.get_goal_location_comparison_period_internal(
  p_organization_id uuid,
  p_from_date date,
  p_to_date date
)
returns table(
  location_id uuid,
  location_name text,
  assigned_goals bigint,
  completed_goals bigint,
  completion_rate numeric,
  teams_involved bigint
)
language plpgsql
stable
security definer
set search_path=''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'goals.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_from_date is null or p_to_date is null or p_from_date>p_to_date or p_to_date>current_date then
    raise exception 'invalid_period' using errcode='22023';
  end if;

  return query
  with accessible_locations as (
    select l.id,l.name
    from public.locations l
    where l.organization_id=p_organization_id and l.is_active=true
      and private.can_access_location(l.id)
  ),
  visible_goals as (
    select g.id,g.location_id,g.status,g.goal_type
    from public.goals g
    join accessible_locations l on l.id=g.location_id
    where g.organization_id=p_organization_id and g.status in ('active','completed')
      and (g.goal_type='manual'
        or (g.goal_type='sales_count' and private.has_permission(p_organization_id,'sales.read'))
        or (g.goal_type='sales_revenue' and private.has_permission(p_organization_id,'sales.read') and private.has_permission(p_organization_id,'finance.read'))
        or (g.goal_type='expense_limit' and private.has_permission(p_organization_id,'finance.read'))
        or (g.goal_type='stock_quantity' and private.has_permission(p_organization_id,'stock.read')))
  ),
  assignments as (
    select ga.location_id,ga.goal_id,ga.user_id,null::uuid as team_id
    from public.goal_assignments ga
    join visible_goals g on g.id=ga.goal_id and g.location_id=ga.location_id
    where ga.organization_id=p_organization_id
      and (ga.created_at at time zone 'UTC')::date between p_from_date and p_to_date
    union
    select ta.location_id,ta.goal_id,tam.user_id,ta.team_id
    from public.goal_team_assignments ta
    join visible_goals g on g.id=ta.goal_id and g.location_id=ta.location_id
    join public.goal_team_assignment_members tam
      on tam.team_assignment_id=ta.id and tam.organization_id=p_organization_id
    where ta.organization_id=p_organization_id
      and (ta.created_at at time zone 'UTC')::date between p_from_date and p_to_date
  ),
  eligible as (
    select distinct a.location_id,a.goal_id,a.team_id,g.status
    from assignments a
    join visible_goals g on g.id=a.goal_id and g.location_id=a.location_id
    join public.organization_members om
      on om.organization_id=p_organization_id and om.user_id=a.user_id and om.status='active'
    where private.member_can_access_location(p_organization_id,a.user_id,a.location_id)
      and private.member_has_permission(p_organization_id,a.user_id,'goals.read')
      and (g.goal_type<>'sales_count' or private.member_has_permission(p_organization_id,a.user_id,'sales.read'))
      and (g.goal_type<>'sales_revenue' or (private.member_has_permission(p_organization_id,a.user_id,'sales.read') and private.member_has_permission(p_organization_id,a.user_id,'finance.read')))
      and (g.goal_type<>'expense_limit' or private.member_has_permission(p_organization_id,a.user_id,'finance.read'))
      and (g.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,a.user_id,'stock.read'))
  ),
  goal_stats as (
    select e.location_id,e.goal_id,max(e.status) as status
    from eligible e
    group by e.location_id,e.goal_id
  ),
  stats as (
    select gs.location_id,count(*)::bigint as assigned_goals,
      count(*) filter(where gs.status='completed')::bigint as completed_goals
    from goal_stats gs
    group by gs.location_id
  ),
  team_stats as (
    select e.location_id,count(distinct e.team_id)::bigint as teams_involved
    from eligible e
    where e.team_id is not null
    group by e.location_id
  )
  select l.id,l.name,coalesce(s.assigned_goals,0),coalesce(s.completed_goals,0),
    case when coalesce(s.assigned_goals,0)=0 then 0
      else round(coalesce(s.completed_goals,0)::numeric/s.assigned_goals*100,1) end,
    coalesce(ts.teams_involved,0)
  from accessible_locations l
  left join stats s on s.location_id=l.id
  left join team_stats ts on ts.location_id=l.id
  order by coalesce(s.completed_goals,0) desc,
    case when coalesce(s.assigned_goals,0)=0 then 0 else s.completed_goals::numeric/s.assigned_goals end desc,
    l.name asc;
end;
$function$;

revoke all on function private.get_goal_location_comparison_period_internal(uuid,date,date) from public,anon;
grant execute on function private.get_goal_location_comparison_period_internal(uuid,date,date) to authenticated,service_role;

create or replace function public.get_goal_location_comparison_period(
  p_organization_id uuid,
  p_from_date date,
  p_to_date date
)
returns table(
  location_id uuid,
  location_name text,
  assigned_goals bigint,
  completed_goals bigint,
  completion_rate numeric,
  teams_involved bigint
)
language sql
stable
security invoker
set search_path=''
as $function$
  select * from private.get_goal_location_comparison_period_internal(
    p_organization_id,p_from_date,p_to_date
  );
$function$;

revoke all on function public.get_goal_location_comparison_period(uuid,date,date) from public,anon;
grant execute on function public.get_goal_location_comparison_period(uuid,date,date) to authenticated,service_role;

commit;
