-- Secure revocation and reassignment of goal owners, plus campaign-wide performance ranking.
begin;

create table public.goal_assignment_events(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 location_id uuid not null,
 goal_id uuid not null,
 target_user_id uuid,
 team_id uuid,
 actor_user_id uuid not null references auth.users(id),
 event_type text not null check(event_type in ('member_assigned','member_revoked','team_assigned','team_revoked')),
 created_at timestamptz not null default now(),
 constraint goal_assignment_events_target_check check(
  (target_user_id is not null and team_id is null) or
  (target_user_id is null and team_id is not null)
 ),
 foreign key(organization_id,location_id) references public.locations(organization_id,id) on delete cascade,
 foreign key(goal_id) references public.goals(id) on delete cascade
);

create index goal_assignment_events_org_location_created_idx
 on public.goal_assignment_events(organization_id,location_id,created_at desc);
create index goal_assignment_events_goal_idx on public.goal_assignment_events(goal_id,created_at desc);

alter table public.goal_assignment_events enable row level security;
create policy goal_assignment_events_read_managers on public.goal_assignment_events
 for select to authenticated using(
  private.has_permission(organization_id,'goals.manage')
  and private.can_access_location(location_id)
  and exists(select 1 from public.goals g where g.id=goal_assignment_events.goal_id
   and g.organization_id=goal_assignment_events.organization_id
   and (g.goal_type='manual'
    or (g.goal_type='sales_count' and private.has_permission(g.organization_id,'sales.read'))
    or (g.goal_type='sales_revenue' and private.has_permission(g.organization_id,'finance.read') and private.has_permission(g.organization_id,'sales.read'))
    or (g.goal_type='expense_limit' and private.has_permission(g.organization_id,'finance.read'))
    or (g.goal_type='stock_quantity' and private.has_permission(g.organization_id,'stock.read')))
  )
 );
revoke all on public.goal_assignment_events from public,anon,authenticated;
grant select on public.goal_assignment_events to authenticated;

create or replace function private.capture_goal_assignment_event()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare
 v_goal_id uuid;
 v_org_id uuid;
 v_location_id uuid;
 v_user_id uuid;
 v_team_id uuid;
 v_event text;
begin
 if tg_table_name='goal_assignments' then
  v_goal_id:=case when tg_op='DELETE' then old.goal_id else new.goal_id end;
  v_org_id:=case when tg_op='DELETE' then old.organization_id else new.organization_id end;
  v_location_id:=case when tg_op='DELETE' then old.location_id else new.location_id end;
  v_user_id:=case when tg_op='DELETE' then old.user_id else new.user_id end;
  v_team_id:=null;
  v_event:=case when tg_op='DELETE' then 'member_revoked' else 'member_assigned' end;
 else
  v_goal_id:=case when tg_op='DELETE' then old.goal_id else new.goal_id end;
  v_org_id:=case when tg_op='DELETE' then old.organization_id else new.organization_id end;
  v_location_id:=case when tg_op='DELETE' then old.location_id else new.location_id end;
  v_user_id:=null;
  v_team_id:=case when tg_op='DELETE' then old.team_id else new.team_id end;
  v_event:=case when tg_op='DELETE' then 'team_revoked' else 'team_assigned' end;
 end if;
 insert into public.goal_assignment_events(organization_id,location_id,goal_id,target_user_id,team_id,actor_user_id,event_type)
 values(v_org_id,v_location_id,v_goal_id,v_user_id,v_team_id,coalesce((select auth.uid()),case when tg_op='DELETE' then old.assigned_by else new.assigned_by end),v_event);
 if tg_op='DELETE' then return old; else return new; end if;
end;
$function$;

revoke all on function private.capture_goal_assignment_event() from public,anon,authenticated;
drop trigger if exists goal_assignments_audit_insert on public.goal_assignments;
drop trigger if exists goal_assignments_audit_delete on public.goal_assignments;
drop trigger if exists goal_team_assignments_audit_insert on public.goal_team_assignments;
drop trigger if exists goal_team_assignments_audit_delete on public.goal_team_assignments;
create trigger goal_assignments_audit_insert after insert on public.goal_assignments
 for each row execute function private.capture_goal_assignment_event();
create trigger goal_assignments_audit_delete after delete on public.goal_assignments
 for each row execute function private.capture_goal_assignment_event();
create trigger goal_team_assignments_audit_insert after insert on public.goal_team_assignments
 for each row execute function private.capture_goal_assignment_event();
create trigger goal_team_assignments_audit_delete after delete on public.goal_team_assignments
 for each row execute function private.capture_goal_assignment_event();

create or replace function public.revoke_goal_assignment(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_user_id uuid
)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage')
  or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if not exists(select 1 from public.goals g where g.id=p_goal_id
  and g.organization_id=p_organization_id and g.location_id=p_location_id) then
  raise exception 'goal_not_found' using errcode='22023';
 end if;
 delete from public.goal_assignments where organization_id=p_organization_id
  and location_id=p_location_id and goal_id=p_goal_id and user_id=p_user_id;
 if not found then raise exception 'goal_assignment_not_found' using errcode='P0002'; end if;
end;
$function$;

create or replace function public.revoke_goal_team_assignment(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_team_id uuid
)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage')
  or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if not exists(select 1 from public.goals g where g.id=p_goal_id
  and g.organization_id=p_organization_id and g.location_id=p_location_id) then
  raise exception 'goal_not_found' using errcode='22023';
 end if;
 delete from public.goal_team_assignments where organization_id=p_organization_id
  and location_id=p_location_id and goal_id=p_goal_id and team_id=p_team_id;
 if not found then raise exception 'goal_team_assignment_not_found' using errcode='P0002'; end if;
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
 if not private.has_permission(p_organization_id,'goals.manage') then
  raise exception 'forbidden' using errcode='42501';
 end if;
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
  where private.member_has_permission(p_organization_id,a.user_id,'goals.read')
   and (cg.goal_type<>'sales_count' or private.member_has_permission(p_organization_id,a.user_id,'sales.read'))
   and (cg.goal_type<>'sales_revenue' or (private.member_has_permission(p_organization_id,a.user_id,'finance.read') and private.member_has_permission(p_organization_id,a.user_id,'sales.read')))
   and (cg.goal_type<>'expense_limit' or private.member_has_permission(p_organization_id,a.user_id,'finance.read'))
   and (cg.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,a.user_id,'stock.read'))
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

revoke all on function public.revoke_goal_assignment(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.revoke_goal_assignment(uuid,uuid,uuid,uuid) to authenticated,service_role;
revoke all on function public.revoke_goal_team_assignment(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.revoke_goal_team_assignment(uuid,uuid,uuid,uuid) to authenticated,service_role;
revoke all on function public.get_goal_campaign_leaderboard(uuid,uuid,integer) from public,anon;
grant execute on function public.get_goal_campaign_leaderboard(uuid,uuid,integer) to authenticated,service_role;

commit;
