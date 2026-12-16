-- Ensure assigned members can access the establishment where the goal lives.
begin;

create or replace function private.member_can_access_location(
 p_organization_id uuid,p_user_id uuid,p_location_id uuid
)
returns boolean language sql stable security definer set search_path=''
as $function$
 select exists(
  select 1 from public.organization_members m
  join public.roles r on r.id=m.role_id
  where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active'
   and (r.code='owner' or exists(
    select 1 from public.member_locations ml
    where ml.organization_id=m.organization_id and ml.member_id=m.id and ml.location_id=p_location_id
   ))
 );
$function$;
revoke all on function private.member_can_access_location(uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.assign_goal_to_member(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_user_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_assignment_id uuid; v_title text; v_type text;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if not private.member_can_access_location(p_organization_id,p_user_id,p_location_id) then
  raise exception 'member_missing_location_access' using errcode='42501';
 end if;
 select g.title,g.goal_type into v_title,v_type from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id and g.status='active'
 for update;
 if not found then raise exception 'goal_not_assignable' using errcode='22023'; end if;
 if not private.member_has_permission(p_organization_id,p_user_id,'goals.read')
  or (v_type='sales_count' and not private.member_has_permission(p_organization_id,p_user_id,'sales.read'))
  or (v_type='sales_revenue' and (not private.member_has_permission(p_organization_id,p_user_id,'finance.read') or not private.member_has_permission(p_organization_id,p_user_id,'sales.read')))
  or (v_type='expense_limit' and not private.member_has_permission(p_organization_id,p_user_id,'finance.read'))
  or (v_type='stock_quantity' and not private.member_has_permission(p_organization_id,p_user_id,'stock.read')) then
  raise exception 'member_missing_goal_permissions' using errcode='42501';
 end if;
 insert into public.goal_assignments(organization_id,location_id,goal_id,user_id,assigned_by)
 values(p_organization_id,p_location_id,p_goal_id,p_user_id,(select auth.uid()))
 on conflict(goal_id,user_id) do update set assigned_by=excluded.assigned_by,created_at=now()
 returning id into v_assignment_id;
 insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
 values(p_organization_id,p_location_id,p_user_id,p_goal_id,'goal_assigned','Nouvel objectif attribué',
  'Vous avez été désigné responsable de l’objectif : ' || v_title)
 on conflict(goal_id,recipient_id,notification_type) do update
 set title=excluded.title,message=excluded.message,created_at=now(),read_at=null;
 return v_assignment_id;
end;
$function$;

create or replace function public.assign_goal_to_team(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_team_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid; v_title text; v_type text; v_user uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if not exists(select 1 from public.goal_teams t where t.id=p_team_id and t.organization_id=p_organization_id and t.is_active) then
  raise exception 'team_not_active' using errcode='22023';
 end if;
 select g.title,g.goal_type into v_title,v_type from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id and g.status='active'
 for update;
 if not found then raise exception 'goal_not_assignable' using errcode='22023'; end if;
 if not exists(select 1 from public.goal_team_members tm where tm.team_id=p_team_id and tm.organization_id=p_organization_id) then
  raise exception 'team_has_no_members' using errcode='22023';
 end if;
 for v_user in select tm.user_id from public.goal_team_members tm where tm.team_id=p_team_id and tm.organization_id=p_organization_id
 loop
  if not private.member_can_access_location(p_organization_id,v_user,p_location_id) then
   raise exception 'team_member_missing_location_access' using errcode='42501';
  end if;
  if not private.member_has_permission(p_organization_id,v_user,'goals.read')
   or (v_type='sales_count' and not private.member_has_permission(p_organization_id,v_user,'sales.read'))
   or (v_type='sales_revenue' and (not private.member_has_permission(p_organization_id,v_user,'finance.read') or not private.member_has_permission(p_organization_id,v_user,'sales.read')))
   or (v_type='expense_limit' and not private.member_has_permission(p_organization_id,v_user,'finance.read'))
   or (v_type='stock_quantity' and not private.member_has_permission(p_organization_id,v_user,'stock.read')) then
   raise exception 'team_member_missing_goal_permissions' using errcode='42501';
  end if;
 end loop;
 insert into public.goal_team_assignments(organization_id,location_id,goal_id,team_id,assigned_by)
 values(p_organization_id,p_location_id,p_goal_id,p_team_id,(select auth.uid()))
 on conflict(goal_id,team_id) do update set assigned_by=excluded.assigned_by,created_at=now()
 returning id into v_id;
 insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
 select p_organization_id,p_location_id,tm.user_id,p_goal_id,'goal_assigned','Objectif attribué à votre équipe',
  'Votre équipe a reçu l’objectif : ' || v_title
 from public.goal_team_members tm where tm.team_id=p_team_id and tm.organization_id=p_organization_id
 on conflict(goal_id,recipient_id,notification_type) do update
 set title=excluded.title,message=excluded.message,created_at=now(),read_at=null;
 return v_id;
end;
$function$;

create or replace function public.add_goal_team_member(
 p_organization_id uuid,p_team_id uuid,p_user_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid; v_goal record;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if not exists(select 1 from public.goal_teams t where t.id=p_team_id and t.organization_id=p_organization_id and t.is_active) then
  raise exception 'team_not_active' using errcode='22023';
 end if;
 if not exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active') then
  raise exception 'member_not_active' using errcode='22023';
 end if;
 for v_goal in
  select g.goal_type,g.location_id from public.goal_team_assignments a
  join public.goals g on g.id=a.goal_id
  where a.team_id=p_team_id and a.organization_id=p_organization_id and g.status='active'
 loop
  if not private.member_can_access_location(p_organization_id,p_user_id,v_goal.location_id) then
   raise exception 'member_missing_location_access' using errcode='42501';
  end if;
  if not private.member_has_permission(p_organization_id,p_user_id,'goals.read')
   or (v_goal.goal_type='sales_count' and not private.member_has_permission(p_organization_id,p_user_id,'sales.read'))
   or (v_goal.goal_type='sales_revenue' and (not private.member_has_permission(p_organization_id,p_user_id,'finance.read') or not private.member_has_permission(p_organization_id,p_user_id,'sales.read')))
   or (v_goal.goal_type='expense_limit' and not private.member_has_permission(p_organization_id,p_user_id,'finance.read'))
   or (v_goal.goal_type='stock_quantity' and not private.member_has_permission(p_organization_id,p_user_id,'stock.read')) then
   raise exception 'member_missing_goal_permissions' using errcode='42501';
  end if;
 end loop;
 insert into public.goal_team_members(organization_id,team_id,user_id,added_by)
 values(p_organization_id,p_team_id,p_user_id,(select auth.uid()))
 on conflict(team_id,user_id) do update set added_by=excluded.added_by,created_at=now()
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function public.get_goal_campaign_leaderboard(
 p_organization_id uuid,p_campaign_id uuid,p_limit integer default 10
)
returns table(user_id uuid,email text,assigned_goals bigint,completed_goals bigint,completion_rate numeric)
language plpgsql stable security definer set search_path=''
as $function$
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
  select tm.user_id,ta.goal_id from public.goal_team_assignments ta
   join campaign_goals cg on cg.id=ta.goal_id and cg.location_id=ta.location_id
   join public.goal_teams t on t.id=ta.team_id and t.organization_id=ta.organization_id and t.is_active
   join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
   join public.organization_members active_member on active_member.organization_id=tm.organization_id
    and active_member.user_id=tm.user_id and active_member.status='active'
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

create or replace function public.get_organization_goal_leaderboard(
 p_organization_id uuid,p_limit integer default 10
)
returns table(user_id uuid,email text,assigned_goals bigint,completed_goals bigint,completion_rate numeric)
language plpgsql stable security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_limit is null or p_limit<1 or p_limit>50 then raise exception 'invalid_limit' using errcode='22023'; end if;
 return query
 with visible_goals as (
  select g.id,g.location_id,g.status,g.goal_type from public.goals g
  where g.organization_id=p_organization_id and g.status in ('active','completed')
   and private.can_access_location(g.location_id)
   and (g.goal_type='manual'
    or (g.goal_type='sales_count' and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='sales_revenue' and private.has_permission(p_organization_id,'finance.read') and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='expense_limit' and private.has_permission(p_organization_id,'finance.read'))
    or (g.goal_type='stock_quantity' and private.has_permission(p_organization_id,'stock.read')))
 ), member_goals as (
  select ga.user_id,ga.goal_id from public.goal_assignments ga
   join visible_goals g on g.id=ga.goal_id and g.location_id=ga.location_id where ga.organization_id=p_organization_id
  union
  select tm.user_id,ta.goal_id from public.goal_team_assignments ta
   join visible_goals g on g.id=ta.goal_id and g.location_id=ta.location_id
   join public.goal_teams t on t.id=ta.team_id and t.organization_id=ta.organization_id and t.is_active
   join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
   join public.organization_members active_member on active_member.organization_id=tm.organization_id and active_member.user_id=tm.user_id and active_member.status='active'
  where ta.organization_id=p_organization_id
 ), eligible as (
  select mg.user_id,mg.goal_id,g.status,g.goal_type,g.location_id from member_goals mg join visible_goals g on g.id=mg.goal_id
  where private.member_can_access_location(p_organization_id,mg.user_id,g.location_id)
   and private.member_has_permission(p_organization_id,mg.user_id,'goals.read')
   and (g.goal_type<>'sales_count' or private.member_has_permission(p_organization_id,mg.user_id,'sales.read'))
   and (g.goal_type<>'sales_revenue' or (private.member_has_permission(p_organization_id,mg.user_id,'finance.read') and private.member_has_permission(p_organization_id,mg.user_id,'sales.read')))
   and (g.goal_type<>'expense_limit' or private.member_has_permission(p_organization_id,mg.user_id,'finance.read'))
   and (g.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,mg.user_id,'stock.read'))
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

create or replace function public.get_goal_leaderboard(
 p_organization_id uuid,p_location_id uuid,p_limit integer default 10
)
returns table(user_id uuid,email text,assigned_goals bigint,completed_goals bigint,completion_rate numeric)
language plpgsql stable security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if p_limit is null or p_limit<1 or p_limit>50 then raise exception 'invalid_limit' using errcode='22023'; end if;
 return query
 with visible_goals as (
  select g.id,g.status,g.goal_type from public.goals g
  where g.organization_id=p_organization_id and g.location_id=p_location_id and g.status in ('active','completed')
   and (g.goal_type='manual'
    or (g.goal_type='sales_count' and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='sales_revenue' and private.has_permission(p_organization_id,'finance.read') and private.has_permission(p_organization_id,'sales.read'))
    or (g.goal_type='expense_limit' and private.has_permission(p_organization_id,'finance.read'))
    or (g.goal_type='stock_quantity' and private.has_permission(p_organization_id,'stock.read')))
 ), member_goals as (
  select ga.user_id,ga.goal_id from public.goal_assignments ga join visible_goals g on g.id=ga.goal_id
   where ga.organization_id=p_organization_id and ga.location_id=p_location_id
  union
  select tm.user_id,ta.goal_id from public.goal_team_assignments ta
   join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
   join public.goal_teams t on t.id=ta.team_id and t.organization_id=ta.organization_id and t.is_active
   join visible_goals g on g.id=ta.goal_id
   join public.organization_members om on om.organization_id=tm.organization_id and om.user_id=tm.user_id and om.status='active'
  where ta.organization_id=p_organization_id and ta.location_id=p_location_id
 ), eligible as (
  select mg.user_id,mg.goal_id,g.status,g.goal_type from member_goals mg join visible_goals g on g.id=mg.goal_id
  where private.member_can_access_location(p_organization_id,mg.user_id,p_location_id)
   and private.member_has_permission(p_organization_id,mg.user_id,'goals.read')
   and (g.goal_type<>'sales_count' or private.member_has_permission(p_organization_id,mg.user_id,'sales.read'))
   and (g.goal_type<>'sales_revenue' or (private.member_has_permission(p_organization_id,mg.user_id,'finance.read') and private.member_has_permission(p_organization_id,mg.user_id,'sales.read')))
   and (g.goal_type<>'expense_limit' or private.member_has_permission(p_organization_id,mg.user_id,'finance.read'))
   and (g.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,mg.user_id,'stock.read'))
 ), stats as (
  select e.user_id,count(*)::bigint assigned_goals,count(*) filter(where e.status='completed')::bigint completed_goals
  from eligible e group by e.user_id
 )
 select om.user_id,u.email::text,coalesce(s.assigned_goals,0),coalesce(s.completed_goals,0),
  case when coalesce(s.assigned_goals,0)=0 then 0 else round(coalesce(s.completed_goals,0)::numeric/s.assigned_goals*100,1) end
 from public.organization_members om join auth.users u on u.id=om.user_id
 left join stats s on s.user_id=om.user_id
 where om.organization_id=p_organization_id and om.status='active'
 order by coalesce(s.completed_goals,0) desc,case when coalesce(s.assigned_goals,0)=0 then 0 else s.completed_goals::numeric/s.assigned_goals end desc,coalesce(s.assigned_goals,0) desc,u.email asc
 limit p_limit;
end;
$function$;

revoke all on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) to authenticated,service_role;
revoke all on function public.assign_goal_to_team(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.assign_goal_to_team(uuid,uuid,uuid,uuid) to authenticated,service_role;
revoke all on function public.add_goal_team_member(uuid,uuid,uuid) from public,anon;
grant execute on function public.add_goal_team_member(uuid,uuid,uuid) to authenticated,service_role;
revoke all on function public.get_goal_campaign_leaderboard(uuid,uuid,integer) from public,anon;
grant execute on function public.get_goal_campaign_leaderboard(uuid,uuid,integer) to authenticated,service_role;
revoke all on function public.get_organization_goal_leaderboard(uuid,integer) from public,anon;
grant execute on function public.get_organization_goal_leaderboard(uuid,integer) to authenticated,service_role;
revoke all on function public.get_goal_leaderboard(uuid,uuid,integer) from public,anon;
grant execute on function public.get_goal_leaderboard(uuid,uuid,integer) to authenticated,service_role;

commit;
