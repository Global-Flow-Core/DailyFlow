-- Repair campaign leaderboard join after immutable team roster snapshotting.
begin;
CREATE OR REPLACE FUNCTION public.get_goal_campaign_leaderboard(p_organization_id uuid, p_campaign_id uuid, p_limit integer DEFAULT 10)
 RETURNS TABLE(user_id uuid, email text, assigned_goals bigint, completed_goals bigint, completion_rate numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_limit is null or p_limit<1 or p_limit>50 then raise exception 'invalid_limit' using errcode='22023'; end if;
 if not exists(select 1 from public.goal_campaigns c where c.id=p_campaign_id and c.organization_id=p_organization_id) then
  raise exception 'campaign_not_found' using errcode='22023';
 end if;
 return query
 with campaign_goals as (
  select g.id,g.location_id,g.status,g.goal_type
  from public.goal_campaign_locations gl
  join public.goals g on g.id=gl.goal_id and g.organization_id=gl.organization_id and g.location_id=gl.location_id
  where gl.organization_id=p_organization_id and gl.campaign_id=p_campaign_id
   and private.can_access_location(gl.location_id)
   and g.status in ('active','completed')
   and (g.goal_type='manual'
    or (g.goal_type='sales_count' and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='sales_revenue' and private.has_permission(p_organization_id,'finance.read') and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='expense_limit' and private.has_permission(p_organization_id,'finance.read'))
    or (g.goal_type='stock_quantity' and private.has_permission(p_organization_id,'stock.read')))
 ), assigned as (
  select ga.user_id,ga.goal_id from public.goal_assignments ga
   join campaign_goals cg on cg.id=ga.goal_id and cg.location_id=ga.location_id
  where ga.organization_id=p_organization_id
  union
  select tam.user_id,ta.goal_id from public.goal_team_assignments ta
   join campaign_goals cg on cg.id=ta.goal_id and cg.location_id=ta.location_id
   join public.goal_team_assignment_members tam on tam.team_assignment_id=ta.id
   join public.organization_members active_member on active_member.organization_id=ta.organization_id
    and active_member.user_id=tam.user_id and active_member.status='active'
  where ta.organization_id=p_organization_id
 ), eligible as (
  select a.user_id,a.goal_id,cg.status,cg.goal_type
  from assigned a join campaign_goals cg on cg.id=a.goal_id
  where private.member_can_access_location(p_organization_id,a.user_id,cg.location_id)
   and private.member_has_permission(p_organization_id,a.user_id,'goals.read')
   and (cg.goal_type<>'sales_count' or private.member_has_permission(p_organization_id,a.user_id,'sales.read'))
   and (cg.goal_type<>'sales_revenue' or (private.member_has_permission(p_organization_id,a.user_id,'finance.read') and private.member_has_permission(p_organization_id,a.user_id,'sales.read')))
   and (cg.goal_type<>'expense_limit' or private.member_has_permission(p_organization_id,a.user_id,'finance.read'))
   and (cg.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,a.user_id,'stock.read'))
 ), stats as (
  select e.user_id,count(*)::bigint assigned_goals,count(*) filter(where e.status='completed')::bigint completed_goals
  from eligible e group by e.user_id
 )
 select om.user_id,u.email::text,s.assigned_goals,s.completed_goals,
  case when s.assigned_goals=0 then 0 else round(s.completed_goals::numeric/s.assigned_goals*100,1) end
 from stats s join public.organization_members om on om.organization_id=p_organization_id and om.user_id=s.user_id and om.status='active'
 join auth.users u on u.id=s.user_id
 order by s.completed_goals desc,case when s.assigned_goals=0 then 0 else s.completed_goals::numeric/s.assigned_goals end desc,s.assigned_goals desc,u.email asc
 limit p_limit;
end;
$function$;
revoke all on function public.get_goal_campaign_leaderboard(uuid,uuid,integer) from public,anon;
grant execute on function public.get_goal_campaign_leaderboard(uuid,uuid,integer) to authenticated,service_role;
commit;
