-- Basic organization teams for collective goal ownership.
begin;

create table public.goal_teams (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(trim(name)) between 2 and 80),
 description text,
 is_active boolean not null default true,
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint goal_teams_org_name_unique unique(organization_id,name),
 constraint goal_teams_id_org_unique unique(id,organization_id)
);
create table public.goal_team_members (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 team_id uuid not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 added_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 constraint goal_team_members_team_org_fk foreign key(team_id,organization_id)
  references public.goal_teams(id,organization_id) on delete cascade,
 constraint goal_team_members_unique unique(team_id,user_id)
);
create table public.goal_team_assignments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 location_id uuid not null,
 goal_id uuid not null references public.goals(id) on delete cascade,
 team_id uuid not null,
 assigned_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 constraint goal_team_assignments_team_org_fk foreign key(team_id,organization_id)
  references public.goal_teams(id,organization_id) on delete cascade,
 constraint goal_team_assignments_goal_team_unique unique(goal_id,team_id),
 constraint goal_team_assignments_location_fk foreign key(organization_id,location_id)
  references public.locations(organization_id,id) on delete cascade
);

create index goal_team_members_org_user_idx on public.goal_team_members(organization_id,user_id);
create index goal_team_assignments_org_location_idx on public.goal_team_assignments(organization_id,location_id,goal_id);

alter table public.goal_teams enable row level security;
alter table public.goal_team_members enable row level security;
alter table public.goal_team_assignments enable row level security;

create policy goal_teams_read_authorized on public.goal_teams
 for select to authenticated using(private.has_permission(organization_id,'goals.read'));
create policy goal_team_members_read_authorized on public.goal_team_members
 for select to authenticated using(private.has_permission(organization_id,'goals.read'));
create policy goal_team_assignments_read_authorized on public.goal_team_assignments
 for select to authenticated using(private.has_permission(organization_id,'goals.read') and private.can_access_location(location_id));

revoke all on public.goal_teams,public.goal_team_members,public.goal_team_assignments from public,anon,authenticated;
grant select on public.goal_teams,public.goal_team_members,public.goal_team_assignments to authenticated;

create or replace function public.create_goal_team(p_organization_id uuid,p_name text,p_description text default null)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_name is null or length(trim(p_name)) not between 2 and 80 or (p_description is not null and length(trim(p_description))>500) then
  raise exception 'invalid_team' using errcode='22023';
 end if;
 insert into public.goal_teams(organization_id,name,description,created_by)
 values(p_organization_id,trim(p_name),nullif(trim(coalesce(p_description,'')),''),(select auth.uid()))
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function public.add_goal_team_member(p_organization_id uuid,p_team_id uuid,p_user_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if not exists(select 1 from public.goal_teams t where t.id=p_team_id and t.organization_id=p_organization_id and t.is_active) then
  raise exception 'team_not_active' using errcode='22023';
 end if;
 if not exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active') then
  raise exception 'member_not_active' using errcode='22023';
 end if;
 insert into public.goal_team_members(organization_id,team_id,user_id,added_by)
 values(p_organization_id,p_team_id,p_user_id,(select auth.uid()))
 on conflict(team_id,user_id) do update set added_by=excluded.added_by,created_at=now()
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function public.assign_goal_to_team(p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_team_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid; v_title text;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if not exists(select 1 from public.goal_teams t where t.id=p_team_id and t.organization_id=p_organization_id and t.is_active) then
  raise exception 'team_not_active' using errcode='22023';
 end if;
 select g.title into v_title from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id and g.status='active'
 for update;
 if not found then raise exception 'goal_not_assignable' using errcode='22023'; end if;
 if not exists(select 1 from public.goal_team_members tm where tm.team_id=p_team_id) then
  raise exception 'team_has_no_members' using errcode='22023';
 end if;
 insert into public.goal_team_assignments(organization_id,location_id,goal_id,team_id,assigned_by)
 values(p_organization_id,p_location_id,p_goal_id,p_team_id,(select auth.uid()))
 on conflict(goal_id,team_id) do update set assigned_by=excluded.assigned_by,created_at=now()
 returning id into v_id;

 insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
 select p_organization_id,p_location_id,tm.user_id,p_goal_id,'goal_assigned',
  'Objectif attribué à votre équipe','Votre équipe a reçu l’objectif : ' || v_title
 from public.goal_team_members tm
 where tm.team_id=p_team_id and tm.organization_id=p_organization_id
 on conflict(goal_id,recipient_id,notification_type) do nothing;
 return v_id;
end;
$function$;

revoke all on function public.create_goal_team(uuid,text,text) from public,anon;
revoke all on function public.add_goal_team_member(uuid,uuid,uuid) from public,anon;
revoke all on function public.assign_goal_to_team(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.create_goal_team(uuid,text,text) to authenticated,service_role;
grant execute on function public.add_goal_team_member(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function public.assign_goal_to_team(uuid,uuid,uuid,uuid) to authenticated,service_role;

commit;
