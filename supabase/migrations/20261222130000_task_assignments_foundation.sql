-- DailyFlow Phase 4: secure task assignments and employee self-service progress.
begin;

insert into public.permissions(code,name,description) values
 ('tasks.read','Consulter les tâches','Voir les tâches autorisées de l’entreprise'),
 ('tasks.manage','Gérer les tâches','Créer, affecter et administrer les tâches'),
 ('tasks.update_assigned','Mettre à jour ses tâches','Mettre à jour le statut et la progression des tâches qui vous sont affectées')
on conflict (code) do nothing;

insert into public.role_permissions(role_id,permission_id)
select r.id,p.id
from public.roles r
cross join public.permissions p
where (r.code in ('owner','admin','manager') and p.code in ('tasks.read','tasks.manage','tasks.update_assigned'))
   or (r.code='employee' and p.code in ('tasks.read','tasks.update_assigned'))
   or (r.code='viewer' and p.code='tasks.read')
on conflict do nothing;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  title text not null check (length(trim(title)) between 2 and 140),
  description text,
  status text not null default 'todo' check (status in ('todo','in_progress','blocked','completed','cancelled')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  progress smallint not null default 0 check (progress between 0 and 100),
  due_at timestamptz,
  assigned_to uuid not null references auth.users(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint tasks_location_same_org_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict,
  constraint tasks_description_length check (description is null or length(trim(description)) <= 2000),
  constraint tasks_completion_consistency check (
    (status='completed' and completed_at is not null and progress=100)
    or (status<>'completed' and completed_at is null)
  )
);

create index tasks_org_location_due_idx
  on public.tasks(organization_id,location_id,due_at)
  where status not in ('completed','cancelled');
create index tasks_assignee_status_idx
  on public.tasks(organization_id,assigned_to,status,due_at);

alter table public.tasks enable row level security;
create policy tasks_read_authorized on public.tasks
  for select to authenticated
  using (
    private.has_permission(organization_id,'tasks.read')
    and private.can_access_location(location_id)
    and (
      private.has_permission(organization_id,'tasks.manage')
      or assigned_to=(select auth.uid())
    )
  );

revoke all on public.tasks from public,anon,authenticated;
grant select on public.tasks to authenticated;

create or replace function public.create_task(
  p_organization_id uuid,
  p_location_id uuid,
  p_title text,
  p_description text,
  p_priority text,
  p_due_at timestamptz,
  p_assigned_to uuid
)
returns uuid
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_task_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'tasks.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_title is null or length(trim(p_title)) not between 2 and 140
     or (p_description is not null and length(trim(p_description))>2000)
     or p_priority is null or p_priority not in ('low','normal','high','urgent')
     or p_assigned_to is null then
    raise exception 'invalid_task' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id=p_organization_id
      and m.user_id=p_assigned_to and m.status='active'
  ) then
    raise exception 'assignee_not_active' using errcode='22023';
  end if;
  if not private.can_manage_org(p_organization_id) and not exists (
    select 1
    from public.member_locations ml
    join public.organization_members m
      on m.id=ml.member_id and m.organization_id=ml.organization_id
    where ml.organization_id=p_organization_id
      and ml.location_id=p_location_id
      and m.user_id=p_assigned_to and m.status='active'
  ) then
    raise exception 'assignee_location_forbidden' using errcode='42501';
  end if;

  insert into public.tasks(
    organization_id,location_id,title,description,priority,due_at,assigned_to,created_by
  ) values (
    p_organization_id,p_location_id,trim(p_title),
    nullif(trim(coalesce(p_description,'')),''),p_priority,p_due_at,
    p_assigned_to,(select auth.uid())
  )
  returning id into v_task_id;
  return v_task_id;
end;
$function$;

create or replace function public.update_assigned_task(
  p_task_id uuid,
  p_status text,
  p_progress smallint
)
returns void
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_task public.tasks%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(
    (select t.organization_id from public.tasks t where t.id=p_task_id),
    'tasks.update_assigned'
  ) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_status is null or p_status not in ('todo','in_progress','blocked','completed')
     or p_progress is null or p_progress not between 0 and 100
     or (p_status='completed' and p_progress<>100) then
    raise exception 'invalid_task_progress' using errcode='22023';
  end if;

  select * into v_task
  from public.tasks t
  where t.id=p_task_id and t.assigned_to=(select auth.uid())
    and private.can_access_location(t.location_id)
  for update;
  if not found then
    raise exception 'assigned_task_not_found' using errcode='42501';
  end if;
  if v_task.status in ('completed','cancelled') then
    raise exception 'task_not_updatable' using errcode='22023';
  end if;

  update public.tasks
  set status=p_status,
      progress=p_progress,
      completed_at=case when p_status='completed' then now() else null end,
      updated_at=now()
  where id=p_task_id;
end;
$function$;

revoke all on function public.create_task(uuid,uuid,text,text,text,timestamptz,uuid) from public,anon;
revoke all on function public.update_assigned_task(uuid,text,smallint) from public,anon;
grant execute on function public.create_task(uuid,uuid,text,text,text,timestamptz,uuid) to authenticated;
grant execute on function public.update_assigned_task(uuid,text,smallint) to authenticated;

create or replace function public.list_task_assignees(p_organization_id uuid)
returns table(user_id uuid,email text,role_name text)
language plpgsql
stable
security definer
set search_path=''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'tasks.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  return query
    select m.user_id,coalesce(nullif(u.email,''),'Compte DailyFlow'),
           coalesce(r.name,'Membre')
    from public.organization_members m
    join auth.users u on u.id=m.user_id
    left join public.roles r on r.id=m.role_id
    where m.organization_id=p_organization_id and m.status='active'
    order by coalesce(nullif(u.email,''),'Compte DailyFlow');
end;
$function$;
revoke all on function public.list_task_assignees(uuid) from public,anon;
grant execute on function public.list_task_assignees(uuid) to authenticated;

commit;