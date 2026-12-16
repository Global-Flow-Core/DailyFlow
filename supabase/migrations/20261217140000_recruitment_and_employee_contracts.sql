-- Phase 4E: recruitment pipeline and employee contract records (no salary fields).
insert into public.permissions(code,name,description)
values
 ('recruitment.read','Consulter les recrutements','Consulter les offres internes et candidatures'),
 ('recruitment.manage','Gérer les recrutements','Créer des postes et gérer les candidatures'),
 ('contracts.read','Consulter ses contrats','Consulter ses propres contrats de travail'),
 ('contracts.hr.read','Consulter les contrats RH','Consulter les contrats des employés autorisés'),
 ('contracts.manage','Gérer les contrats','Créer et mettre à jour les contrats de travail')
on conflict(code) do nothing;

insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code in ('owner','admin','manager') and p.code in ('recruitment.read','recruitment.manage','contracts.read','contracts.hr.read','contracts.manage'))
   or (r.code='employee' and p.code='contracts.read')
on conflict do nothing;

create table public.recruitment_jobs (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 location_id uuid not null,
 title text not null,
 department text,
 employment_type text not null check(employment_type in ('permanent','fixed_term','temporary','intern','contractor')),
 description text not null,
 status text not null default 'draft' check(status in ('draft','open','closed')),
 closing_date date,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
 unique(id,organization_id),
 check(length(trim(title)) between 1 and 160 and length(trim(description)) between 1 and 5000 and (department is null or length(department)<=120))
);

create table public.recruitment_applications (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 job_id uuid not null,
 location_id uuid not null,
 candidate_name text not null,
 candidate_email text not null,
 candidate_phone text,
 stage text not null default 'applied' check(stage in ('applied','screening','interview','offer','hired','rejected')),
 notes text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(job_id,organization_id) references public.recruitment_jobs(id,organization_id) on delete cascade,
 foreign key(location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
 check(length(trim(candidate_name)) between 1 and 160),
 check(length(trim(candidate_email)) between 3 and 254 and candidate_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
 check(candidate_phone is null or length(candidate_phone)<=40),
 check(notes is null or length(notes)<=3000)
);

create unique index recruitment_application_job_email_unique on public.recruitment_applications(job_id,lower(candidate_email));
create index recruitment_jobs_org_status_idx on public.recruitment_jobs(organization_id,status,created_at desc);
create index recruitment_jobs_location_org_idx on public.recruitment_jobs(location_id,organization_id);
create index recruitment_applications_org_stage_idx on public.recruitment_applications(organization_id,stage,created_at desc);
create index recruitment_applications_job_org_idx on public.recruitment_applications(job_id,organization_id);
create index recruitment_applications_location_org_idx on public.recruitment_applications(location_id,organization_id);
create index recruitment_jobs_created_by_idx on public.recruitment_jobs(created_by);
create index recruitment_applications_created_by_idx on public.recruitment_applications(created_by);

create table public.employee_contracts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 employee_id uuid not null,
 employee_user_id uuid not null references auth.users(id) on delete cascade,
 location_id uuid not null,
 reference text,
 contract_type text not null check(contract_type in ('permanent','fixed_term','temporary','internship','contractor')),
 position_title text not null,
 start_date date not null,
 end_date date,
 status text not null default 'active' check(status in ('planned','active','expired','terminated')),
 notes text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(employee_id,organization_id) references public.employees(id,organization_id) on delete cascade,
 foreign key(location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
 check(end_date is null or end_date>=start_date),
 check(length(trim(position_title)) between 1 and 160),
 check(reference is null or length(reference)<=80),
 check(notes is null or length(notes)<=3000)
);

create unique index employee_contract_reference_unique on public.employee_contracts(organization_id,reference) where reference is not null;
create index employee_contract_employee_org_idx on public.employee_contracts(employee_id,organization_id);
create index employee_contract_user_idx on public.employee_contracts(employee_user_id);
create index employee_contract_location_org_idx on public.employee_contracts(location_id,organization_id);
create index employee_contract_created_by_idx on public.employee_contracts(created_by);
create index employee_contract_org_status_idx on public.employee_contracts(organization_id,status,start_date desc);

alter table public.recruitment_jobs enable row level security;
alter table public.recruitment_applications enable row level security;
alter table public.employee_contracts enable row level security;

create policy recruitment_jobs_read_authorized on public.recruitment_jobs
for select to authenticated using (private.has_permission(organization_id,'recruitment.read') and private.can_access_location(location_id));
create policy recruitment_applications_read_authorized on public.recruitment_applications
for select to authenticated using (private.has_permission(organization_id,'recruitment.read') and private.can_access_location(location_id));
create policy employee_contracts_read_authorized on public.employee_contracts
for select to authenticated using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(organization_id,'contracts.hr.read') and private.can_access_location(location_id))
);

revoke all on public.recruitment_jobs,public.recruitment_applications,public.employee_contracts from anon,authenticated,public;
grant select on public.recruitment_jobs,public.recruitment_applications,public.employee_contracts to authenticated;

create or replace function private.create_recruitment_job_internal(p_organization_id uuid,p_location_id uuid,p_title text,p_department text,p_employment_type text,p_description text,p_closing_date date default null)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'recruitment.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_title is null or length(trim(p_title)) not between 1 and 160 or (p_department is not null and length(p_department)>120)
  or p_employment_type not in ('permanent','fixed_term','temporary','intern','contractor')
  or p_description is null or length(trim(p_description)) not between 1 and 5000
  or (p_closing_date is not null and p_closing_date<current_date) then
  raise exception 'invalid_recruitment_job' using errcode='22023';
 end if;
 if not exists(select 1 from public.locations l where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active=true and private.can_access_location(l.id)) then
  raise exception 'location_not_accessible' using errcode='42501';
 end if;
 insert into public.recruitment_jobs(organization_id,location_id,title,department,employment_type,description,closing_date,created_by)
 values(p_organization_id,p_location_id,trim(p_title),nullif(trim(coalesce(p_department,'')),''),p_employment_type,trim(p_description),p_closing_date,(select auth.uid()))
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function private.create_recruitment_application_internal(p_organization_id uuid,p_job_id uuid,p_candidate_name text,p_candidate_email text,p_candidate_phone text default null,p_notes text default null)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_location_id uuid; v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'recruitment.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_candidate_name is null or length(trim(p_candidate_name)) not between 1 and 160
  or p_candidate_email is null or length(trim(p_candidate_email)) not between 3 and 254
  or p_candidate_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
  or (p_candidate_phone is not null and length(p_candidate_phone)>40)
  or (p_notes is not null and length(p_notes)>3000) then
  raise exception 'invalid_recruitment_candidate' using errcode='22023';
 end if;
 select j.location_id into v_location_id from public.recruitment_jobs j
 where j.id=p_job_id and j.organization_id=p_organization_id and j.status='open'
  and (j.closing_date is null or j.closing_date>=current_date)
  and private.can_access_location(j.location_id);
 if v_location_id is null then raise exception 'open_job_not_found_or_forbidden' using errcode='P0002'; end if;
 insert into public.recruitment_applications(organization_id,job_id,location_id,candidate_name,candidate_email,candidate_phone,notes,created_by)
 values(p_organization_id,p_job_id,v_location_id,trim(p_candidate_name),lower(trim(p_candidate_email)),nullif(trim(coalesce(p_candidate_phone,'')),''),nullif(trim(coalesce(p_notes,'')),''),(select auth.uid()))
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function private.update_recruitment_application_stage_internal(p_organization_id uuid,p_application_id uuid,p_stage text,p_notes text default null)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'recruitment.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_stage not in ('applied','screening','interview','offer','hired','rejected') or (p_notes is not null and length(p_notes)>3000) then
  raise exception 'invalid_application_stage' using errcode='22023';
 end if;
 update public.recruitment_applications a set stage=p_stage,notes=coalesce(nullif(trim(coalesce(p_notes,'')),''),a.notes),updated_at=now()
 where a.id=p_application_id and a.organization_id=p_organization_id and private.can_access_location(a.location_id);
 if not found then raise exception 'application_not_found_or_forbidden' using errcode='P0002'; end if;
end;
$function$;

create or replace function private.create_employee_contract_internal(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_contract_type text,p_position_title text,p_start_date date,p_end_date date default null,p_reference text default null,p_notes text default null)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_user_id uuid; v_status text; v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'contracts.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_contract_type not in ('permanent','fixed_term','temporary','internship','contractor')
  or p_position_title is null or length(trim(p_position_title)) not between 1 and 160
  or p_start_date is null or (p_end_date is not null and p_end_date<p_start_date)
  or (p_reference is not null and length(p_reference)>80) or (p_notes is not null and length(p_notes)>3000) then
  raise exception 'invalid_employee_contract' using errcode='22023';
 end if;
 select e.user_id into v_user_id from public.employees e join public.employee_locations el on el.employee_id=e.id
 where e.id=p_employee_id and e.organization_id=p_organization_id and el.location_id=p_location_id
  and e.user_id is not null and private.can_access_location(p_location_id);
 if v_user_id is null then raise exception 'linked_employee_and_location_required' using errcode='22023'; end if;
 v_status:=case when p_start_date>current_date then 'planned' when p_end_date is not null and p_end_date<current_date then 'expired' else 'active' end;
 insert into public.employee_contracts(organization_id,employee_id,employee_user_id,location_id,reference,contract_type,position_title,start_date,end_date,status,notes,created_by)
 values(p_organization_id,p_employee_id,v_user_id,p_location_id,nullif(trim(coalesce(p_reference,'')),''),p_contract_type,trim(p_position_title),p_start_date,p_end_date,v_status,nullif(trim(coalesce(p_notes,'')),''),(select auth.uid()))
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function private.update_employee_contract_status_internal(p_organization_id uuid,p_contract_id uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'contracts.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_status not in ('active','expired','terminated') then raise exception 'invalid_contract_status' using errcode='22023'; end if;
 update public.employee_contracts c set status=p_status,updated_at=now()
 where c.id=p_contract_id and c.organization_id=p_organization_id and private.can_access_location(c.location_id);
 if not found then raise exception 'contract_not_found_or_forbidden' using errcode='P0002'; end if;
end;
$function$;

revoke all on function private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date) from public,anon;
revoke all on function private.create_recruitment_application_internal(uuid,uuid,text,text,text,text) from public,anon;
revoke all on function private.update_recruitment_application_stage_internal(uuid,uuid,text,text) from public,anon;
revoke all on function private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text,text) from public,anon;
revoke all on function private.update_employee_contract_status_internal(uuid,uuid,text) from public,anon;
grant execute on function private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date) to authenticated,service_role;
grant execute on function private.create_recruitment_application_internal(uuid,uuid,text,text,text,text) to authenticated,service_role;
grant execute on function private.update_recruitment_application_stage_internal(uuid,uuid,text,text) to authenticated,service_role;
grant execute on function private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text,text) to authenticated,service_role;
grant execute on function private.update_employee_contract_status_internal(uuid,uuid,text) to authenticated,service_role;

create function public.create_recruitment_job(p_organization_id uuid,p_location_id uuid,p_title text,p_department text,p_employment_type text,p_description text,p_closing_date date default null)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_recruitment_job_internal(p_organization_id,p_location_id,p_title,p_department,p_employment_type,p_description,p_closing_date); $$;
create function public.create_recruitment_application(p_organization_id uuid,p_job_id uuid,p_candidate_name text,p_candidate_email text,p_candidate_phone text default null,p_notes text default null)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_recruitment_application_internal(p_organization_id,p_job_id,p_candidate_name,p_candidate_email,p_candidate_phone,p_notes); $$;
create function public.update_recruitment_application_stage(p_organization_id uuid,p_application_id uuid,p_stage text,p_notes text default null)
returns void language sql security invoker set search_path=''
as $$ select private.update_recruitment_application_stage_internal(p_organization_id,p_application_id,p_stage,p_notes); $$;
create function public.create_employee_contract(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_contract_type text,p_position_title text,p_start_date date,p_end_date date default null,p_reference text default null,p_notes text default null)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_employee_contract_internal(p_organization_id,p_employee_id,p_location_id,p_contract_type,p_position_title,p_start_date,p_end_date,p_reference,p_notes); $$;
create function public.update_employee_contract_status(p_organization_id uuid,p_contract_id uuid,p_status text)
returns void language sql security invoker set search_path=''
as $$ select private.update_employee_contract_status_internal(p_organization_id,p_contract_id,p_status); $$;

revoke all on function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) from public,anon;
revoke all on function public.create_recruitment_application(uuid,uuid,text,text,text,text) from public,anon;
revoke all on function public.update_recruitment_application_stage(uuid,uuid,text,text) from public,anon;
revoke all on function public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text,text) from public,anon;
revoke all on function public.update_employee_contract_status(uuid,uuid,text) from public,anon;
grant execute on function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) to authenticated,service_role;
grant execute on function public.create_recruitment_application(uuid,uuid,text,text,text,text) to authenticated,service_role;
grant execute on function public.update_recruitment_application_stage(uuid,uuid,text,text) to authenticated,service_role;
grant execute on function public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text,text) to authenticated,service_role;
grant execute on function public.update_employee_contract_status(uuid,uuid,text) to authenticated,service_role;
