-- Secure team administration and a manager-only objective completion leaderboard.
begin;

create or replace function public.remove_goal_team_member(
 p_organization_id uuid,p_team_id uuid,p_user_id uuid
)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if not exists(select 1 from public.goal_teams t where t.id=p_team_id and t.organization_id=p_organization_id) then
  raise exception 'team_not_found' using errcode='22023';
 end if;
 delete from public.goal_team_members
 where organization_id=p_organization_id and team_id=p_team_id and user_id=p_user_id;
 if not found then raise exception 'team_member_not_found' using errcode='P0002'; end if;
end;
$function$;

create or replace function public.archive_goal_team(
 p_organization_id uuid,p_team_id uuid
)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 update public.goal_teams set is_active=false,updated_at=now()
 where id=p_team_id and organization_id=p_organization_id and is_active=true;
 if not found then raise exception 'team_not_active' using errcode='P0002'; end if;
end;
$function$;

create or replace function public.get_goal_leaderboard(
 p_organization_id uuid,p_location_id uuid,p_limit integer default 10
)
returns table(
 user_id uuid,email text,assigned_goals bigint,completed_goals bigint,completion_rate numeric
)
language plpgsql stable security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage')
  or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if p_limit is null or p_limit<1 or p_limit>50 then
  raise exception 'invalid_limit' using errcode='22023';
 end if;

 return query
 with visible_goals as (
  select g.id,g.status
  from public.goals g
  where g.organization_id=p_organization_id and g.location_id=p_location_id
   and g.status in ('active','completed')
   and (
    g.goal_type='manual'
    or (g.goal_type='sales_count' and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='sales_revenue' and private.has_permission(p_organization_id,'finance.read') and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='expense_limit' and private.has_permission(p_organization_id,'finance.read'))
    or (g.goal_type='stock_quantity' and private.has_permission(p_organization_id,'stock.read'))
   )
 ),
 member_goals as (
  select ga.user_id,ga.goal_id from public.goal_assignments ga
   join visible_goals g on g.id=ga.goal_id
   where ga.organization_id=p_organization_id and ga.location_id=p_location_id
  union
  select tm.user_id,ta.goal_id from public.goal_team_assignments ta
   join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
   join visible_goals g on g.id=ta.goal_id
   join public.organization_members om on om.organization_id=tm.organization_id and om.user_id=tm.user_id and om.status='active'
   where ta.organization_id=p_organization_id and ta.location_id=p_location_id
 ),
 stats as (
  select mg.user_id,count(*)::bigint assigned_goals,
   count(*) filter(where g.status='completed')::bigint completed_goals
  from member_goals mg join visible_goals g on g.id=mg.goal_id
  group by mg.user_id
 )
 select om.user_id,u.email,coalesce(s.assigned_goals,0),coalesce(s.completed_goals,0),
  case when coalesce(s.assigned_goals,0)=0 then 0
   else round(coalesce(s.completed_goals,0)::numeric/s.assigned_goals*100,1) end
 from public.organization_members om
 join auth.users u on u.id=om.user_id
 left join stats s on s.user_id=om.user_id
 where om.organization_id=p_organization_id and om.status='active'
 order by coalesce(s.completed_goals,0) desc,
  case when coalesce(s.assigned_goals,0)=0 then 0 else s.completed_goals::numeric/s.assigned_goals end desc,
  coalesce(s.assigned_goals,0) desc,u.email asc
 limit p_limit;
end;
$function$;

revoke all on function public.remove_goal_team_member(uuid,uuid,uuid) from public,anon;
revoke all on function public.archive_goal_team(uuid,uuid) from public,anon;
revoke all on function public.get_goal_leaderboard(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.remove_goal_team_member(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function public.archive_goal_team(uuid,uuid) to authenticated,service_role;
grant execute on function public.get_goal_leaderboard(uuid,uuid,integer) to authenticated,service_role;

commit;
