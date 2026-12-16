-- DailyFlow Phase 4: company goals with manual and sales-count tracking.
begin;

insert into public.permissions(code,name,description) values
 ('goals.read','Consulter les objectifs','Voir les objectifs de l’entreprise et leur progression'),
 ('goals.manage','Gérer les objectifs','Créer des objectifs et mettre à jour leur progression')
on conflict (code) do nothing;

insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code in ('admin','manager') and p.code in ('goals.read','goals.manage'))
   or (r.code in ('employee','viewer') and p.code='goals.read')
on conflict do nothing;

create table public.goals (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 location_id uuid not null,
 title text not null check(length(trim(title)) between 2 and 120),
 description text,
 goal_type text not null check(goal_type in ('manual','sales_count')),
 target_value numeric(16,2) not null check(target_value > 0),
 current_value numeric(16,2) not null default 0 check(current_value >= 0),
 unit_label text not null default 'unités' check(length(trim(unit_label)) between 1 and 24),
 starts_on date not null,
 due_on date not null,
 status text not null default 'active' check(status in ('active','completed','cancelled')),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint goals_date_range check(due_on >= starts_on),
 constraint goals_location_same_org_fk foreign key(organization_id,location_id)
  references public.locations(organization_id,id) on delete restrict
);
create index goals_org_location_status_due_idx on public.goals(organization_id,location_id,status,due_on);
alter table public.goals enable row level security;
create policy goals_select_authorized on public.goals for select to authenticated
 using(private.has_permission(organization_id,'goals.read') and private.can_access_location(location_id));
revoke all on public.goals from public,anon,authenticated;
grant select on public.goals to authenticated;

create or replace function public.create_goal(
 p_organization_id uuid,p_location_id uuid,p_title text,p_description text,
 p_goal_type text,p_target_value numeric,p_unit_label text,p_starts_on date,p_due_on date
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if p_title is null or length(trim(p_title)) not between 2 and 120
  or (p_description is not null and length(trim(p_description))>1000)
  or p_goal_type not in ('manual','sales_count')
  or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999
  or p_unit_label is null or length(trim(p_unit_label)) not between 1 and 24
  or p_starts_on is null or p_due_on is null or p_due_on<p_starts_on then
  raise exception 'invalid_goal' using errcode='22023';
 end if;
 insert into public.goals(organization_id,location_id,title,description,goal_type,target_value,unit_label,starts_on,due_on,created_by)
 values(p_organization_id,p_location_id,trim(p_title),nullif(trim(coalesce(p_description,'')),''),p_goal_type,p_target_value,trim(p_unit_label),p_starts_on,p_due_on,(select auth.uid()))
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function public.update_manual_goal_progress(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_current_value numeric
)
returns void language plpgsql security definer set search_path=''
as $function$
declare v_goal public.goals%rowtype;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if p_current_value is null or p_current_value<0 or p_current_value>99999999999999 then
  raise exception 'invalid_goal_progress' using errcode='22023';
 end if;
 select * into v_goal from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id
 for update;
 if not found or v_goal.status<>'active' or v_goal.goal_type<>'manual' then
  raise exception 'goal_not_updatable' using errcode='22023';
 end if;
 update public.goals set current_value=p_current_value,
  status=case when p_current_value>=target_value then 'completed' else 'active' end,
  updated_at=now()
 where id=p_goal_id and organization_id=p_organization_id and location_id=p_location_id;
end;
$function$;

revoke all on function public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date) from public,anon;
revoke all on function public.update_manual_goal_progress(uuid,uuid,uuid,numeric) from public,anon;
grant execute on function public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date) to authenticated,service_role;
grant execute on function public.update_manual_goal_progress(uuid,uuid,uuid,numeric) to authenticated,service_role;

commit;