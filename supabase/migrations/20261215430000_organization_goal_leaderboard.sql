-- Organization-wide leaderboard across all locations the manager can access.
begin;

create or replace function public.get_organization_goal_leaderboard(
 p_organization_id uuid,p_limit integer default 10
)
returns table(user_id uuid,email text,assigned_goals bigint,completed_goals bigint,completion_rate numeric)
language plpgsql stable security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if p_limit is null or p_limit<1 or p_limit>50 then raise exception 'invalid_limit' using errcode='22023'; end if;
 return query
 with visible_goals as (
  select g.id,g.location_id,g.status,g.goal_type
  from public.goals g
  where g.organization_id=p_organization_id
   and g.status in ('active','completed')
   and private.can_access_location(g.location_id)
   and (g.goal_type='manual'
    or (g.goal_type='sales_count' and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='sales_revenue' and private.has_permission(p_organization_id,'finance.read') and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='expense_limit' and private.has_permission(p_organization_id,'finance.read'))
    or (g.goal_type='stock_quantity' and private.has_permission(p_organization_id,'stock.read')))
 ), member_goals as (
  select ga.user_id,ga.goal_id from public.goal_assignments ga
   join visible_goals g on g.id=ga.goal_id and g.location_id=ga.location_id
  where ga.organization_id=p_organization_id
  union
  select tm.user_id,ta.goal_id from public.goal_team_assignments ta
   join visible_goals g on g.id=ta.goal_id and g.location_id=ta.location_id
   join public.goal_teams t on t.id=ta.team_id and t.organization_id=ta.organization_id and t.is_active
   join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
   join public.organization_members active_member on active_member.organization_id=tm.organization_id
    and active_member.user_id=tm.user_id and active_member.status='active'
  where ta.organization_id=p_organization_id
 ), eligible as (
  select mg.user_id,mg.goal_id,g.status,g.goal_type
  from member_goals mg join visible_goals g on g.id=mg.goal_id
  where private.member_has_permission(p_organization_id,mg.user_id,'goals.read')
   and (g.goal_type<>'sales_count' or private.member_has_permission(p_organization_id,mg.user_id,'sales.read'))
   and (g.goal_type<>'sales_revenue' or (private.member_has_permission(p_organization_id,mg.user_id,'finance.read') and private.member_has_permission(p_organization_id,mg.user_id,'sales.read')))
   and (g.goal_type<>'expense_limit' or private.member_has_permission(p_organization_id,mg.user_id,'finance.read'))
   and (g.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,mg.user_id,'stock.read'))
 ), stats as (
  select e.user_id,count(*)::bigint assigned_goals,
   count(*) filter(where e.status='completed')::bigint completed_goals
  from eligible e group by e.user_id
 )
 select om.user_id,u.email::text,s.assigned_goals,s.completed_goals,
  case when s.assigned_goals=0 then 0 else round(s.completed_goals::numeric/s.assigned_goals*100,1) end
 from stats s
 join public.organization_members om on om.organization_id=p_organization_id and om.user_id=s.user_id and om.status='active'
 join auth.users u on u.id=s.user_id
 order by s.completed_goals desc,
  case when s.assigned_goals=0 then 0 else s.completed_goals::numeric/s.assigned_goals end desc,
  s.assigned_goals desc,u.email asc
 limit p_limit;
end;
$function$;

revoke all on function public.get_organization_goal_leaderboard(uuid,integer) from public,anon;
grant execute on function public.get_organization_goal_leaderboard(uuid,integer) to authenticated,service_role;

commit;
