-- DailyFlow Phase 4A: secure employee directory across multiple establishments.
insert into public.permissions (code,name,description)
values
  ('hr.read','Consulter les employés','Voir les fiches employés des établissements autorisés'),
  ('hr.manage','Gérer les employés','Créer les employés et modifier leur statut')
on conflict (code) do nothing;

insert into public.role_permissions (role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code in ('owner','admin') and p.code in ('hr.read','hr.manage'))
   or (r.code='manager' and p.code='hr.read')
on conflict do nothing;

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_number text not null,
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  job_title text,
  department text,
  employment_type text not null default 'permanent',
  status text not null default 'active',
  hired_on date not null,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,employee_number),
  constraint employees_number_format check (employee_number ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$'),
  constraint employees_first_name_check check (length(trim(first_name)) between 1 and 100),
  constraint employees_last_name_check check (length(trim(last_name)) between 1 and 100),
  constraint employees_email_check check (email is null or (length(trim(email)) between 3 and 320)),
  constraint employees_phone_check check (phone is null or length(trim(phone)) <= 40),
  constraint employees_job_title_check check (job_title is null or length(trim(job_title)) <= 120),
  constraint employees_department_check check (department is null or length(trim(department)) <= 100),
  constraint employees_employment_type_check check (employment_type in ('permanent','fixed_term','temporary','intern','contractor')),
  constraint employees_status_check check (status in ('active','on_leave','suspended','terminated')),
  constraint employees_notes_check check (notes is null or length(trim(notes)) <= 1000)
);

create table public.employee_locations (
  organization_id uuid not null,
  employee_id uuid not null,
  location_id uuid not null,
  is_primary boolean not null default false,
  assigned_at timestamptz not null default now(),
  primary key (employee_id,location_id),
  foreign key (employee_id,organization_id) references public.employees(id,organization_id) on delete cascade,
  foreign key (location_id,organization_id) references public.locations(id,organization_id) on delete restrict
);

create unique index employee_locations_one_primary on public.employee_locations(employee_id) where is_primary;
create index employees_org_status_idx on public.employees(organization_id,status,created_at desc);
create index employee_locations_location_idx on public.employee_locations(organization_id,location_id);

alter table public.employees enable row level security;
alter table public.employee_locations enable row level security;

create policy employees_select_authorized on public.employees for select to authenticated
using (
  private.has_permission(organization_id,'hr.read')
  and exists (
    select 1 from public.employee_locations el
    where el.organization_id=employees.organization_id
      and el.employee_id=employees.id
      and private.can_access_location(el.location_id)
  )
);
create policy employee_locations_select_authorized on public.employee_locations for select to authenticated
using (private.has_permission(organization_id,'hr.read') and private.can_access_location(location_id));

revoke all on public.employees,public.employee_locations from anon,authenticated,public;
grant select on public.employees,public.employee_locations to authenticated;

create or replace function public.create_employee(
  p_organization_id uuid,p_employee_number text,p_first_name text,p_last_name text,
  p_email text,p_phone text,p_job_title text,p_department text,p_employment_type text,
  p_hired_on date,p_notes text,p_location_ids uuid[],p_primary_location_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare v_employee_id uuid; v_location_count integer;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'hr.manage') then raise exception 'forbidden' using errcode='42501'; end if;
  if p_employee_number is null or p_employee_number !~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$'
     or p_first_name is null or length(trim(p_first_name)) not between 1 and 100
     or p_last_name is null or length(trim(p_last_name)) not between 1 and 100
     or (p_email is not null and length(trim(p_email)) not between 3 and 320)
     or (p_phone is not null and length(trim(p_phone)) > 40)
     or (p_job_title is not null and length(trim(p_job_title)) > 120)
     or (p_department is not null and length(trim(p_department)) > 100)
     or p_employment_type is null or p_employment_type not in ('permanent','fixed_term','temporary','intern','contractor')
     or p_hired_on is null or (p_notes is not null and length(trim(p_notes)) > 1000)
     or p_location_ids is null or cardinality(p_location_ids) not between 1 and 20
     or p_primary_location_id is null or not (p_primary_location_id = any(p_location_ids)) then
    raise exception 'invalid_employee' using errcode='22023';
  end if;
  select count(distinct requested.location_id)::integer into v_location_count
  from unnest(p_location_ids) as requested(location_id)
  join public.locations l on l.id=requested.location_id and l.organization_id=p_organization_id and l.is_active=true
  where private.can_access_location(l.id);
  if v_location_count <> cardinality(p_location_ids) then
    raise exception 'invalid_employee_locations' using errcode='42501';
  end if;
  insert into public.employees(
    organization_id,employee_number,first_name,last_name,email,phone,job_title,department,
    employment_type,hired_on,notes,created_by
  )
  values(
    p_organization_id,trim(p_employee_number),trim(p_first_name),trim(p_last_name),
    nullif(lower(trim(coalesce(p_email,''))),''),nullif(trim(coalesce(p_phone,'')),''),
    nullif(trim(coalesce(p_job_title,'')),''),nullif(trim(coalesce(p_department,'')),''),
    p_employment_type,p_hired_on,nullif(trim(coalesce(p_notes,'')),''),(select auth.uid())
  ) returning id into v_employee_id;
  insert into public.employee_locations(organization_id,employee_id,location_id,is_primary)
  select p_organization_id,v_employee_id,requested.location_id,requested.location_id=p_primary_location_id
  from unnest(p_location_ids) as requested(location_id);
  return v_employee_id;
end;
$function$;

create or replace function public.update_employee_status(p_organization_id uuid,p_employee_id uuid,p_status text)
returns void language plpgsql security definer set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'hr.manage') then raise exception 'forbidden' using errcode='42501'; end if;
  if p_status is null or p_status not in ('active','on_leave','suspended','terminated') then
    raise exception 'invalid_employee_status' using errcode='22023';
  end if;
  if not exists (select 1 from public.employees e where e.id=p_employee_id and e.organization_id=p_organization_id) then
    raise exception 'employee_not_found' using errcode='P0002';
  end if;
  if not exists (
    select 1 from public.employee_locations el where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id and private.can_access_location(el.location_id)
  ) or exists (
    select 1 from public.employee_locations el where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id and not private.can_access_location(el.location_id)
  ) then raise exception 'forbidden' using errcode='42501'; end if;
  update public.employees set status=p_status,updated_at=now()
  where id=p_employee_id and organization_id=p_organization_id;
end;
$function$;

revoke all on function public.create_employee(uuid,text,text,text,text,text,text,text,text,date,text,uuid[],uuid) from public,anon;
revoke all on function public.update_employee_status(uuid,uuid,text) from public,anon;
grant execute on function public.create_employee(uuid,text,text,text,text,text,text,text,text,date,text,uuid[],uuid) to authenticated,service_role;
grant execute on function public.update_employee_status(uuid,uuid,text) to authenticated,service_role;

comment on table public.employees is 'Employee directory. Personal records are visible only to HR readers with access to at least one assigned establishment.';
comment on table public.employee_locations is 'Many-to-many employee assignments to establishments, with one primary location per employee.';
