-- Assign company goals to active DailyFlow member accounts.
begin;

create table public.goal_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  location_id uuid not null,
  goal_id uuid not null references public.goals(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  assigned_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint goal_assignments_unique_member unique(goal_id,user_id),
  constraint goal_assignments_goal_org_fk foreign key(organization_id,location_id)
    references public.locations(organization_id,id) on delete cascade
);

create index goal_assignments_org_user_idx
  on public.goal_assignments(organization_id,user_id,created_at desc);

alter table public.goal_assignments enable row level security;
create policy goal_assignments_read_authorized on public.goal_assignments
  for select to authenticated
  using (
    private.has_permission(organization_id,'goals.read')
    and private.can_access_location(location_id)
  );
revoke all on public.goal_assignments from public,anon,authenticated;
grant select on public.goal_assignments to authenticated;

create or replace function public.list_goal_members(p_organization_id uuid)
returns table(user_id uuid,email text,role_name text)
language plpgsql stable security definer set search_path=''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'goals.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  return query
    select m.user_id, coalesce(nullif(u.email,''),'Compte DailyFlow'),
           coalesce(r.name,'Membre')
    from public.organization_members m
    join auth.users u on u.id=m.user_id
    left join public.roles r on r.id=m.role_id
    where m.organization_id=p_organization_id
      and m.status='active'
    order by coalesce(nullif(u.email,''),'Compte DailyFlow');
end;
$function$;

create or replace function public.assign_goal_to_member(
  p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_user_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare
  v_assignment_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'goals.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id=p_organization_id
      and m.user_id=p_user_id and m.status='active'
  ) then
    raise exception 'member_not_active' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.goals g
    where g.id=p_goal_id and g.organization_id=p_organization_id
      and g.location_id=p_location_id and g.status='active'
  ) then
    raise exception 'goal_not_assignable' using errcode='22023';
  end if;

  insert into public.goal_assignments(
    organization_id,location_id,goal_id,user_id,assigned_by
  ) values (
    p_organization_id,p_location_id,p_goal_id,p_user_id,(select auth.uid())
  )
  on conflict(goal_id,user_id) do update
    set assigned_by=excluded.assigned_by,created_at=now()
  returning id into v_assignment_id;

  return v_assignment_id;
end;
$function$;

revoke all on function public.list_goal_members(uuid) from public,anon;
revoke all on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.list_goal_members(uuid) to authenticated,service_role;
grant execute on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) to authenticated,service_role;

commit;
