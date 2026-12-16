alter table public.employee_career_history add column organization_name text;
alter table public.employee_career_history add column location_name text;
update public.employee_career_history h set organization_name=o.name from public.organizations o where o.id=h.organization_id;
update public.employee_career_history h set location_name=l.name from public.locations l where l.id=h.location_id;
update public.employee_career_history set organization_name='Entreprise',location_name='Établissement' where organization_name is null or location_name is null;
alter table public.employee_career_history alter column organization_name set not null;
alter table public.employee_career_history alter column location_name set not null;
create or replace function private.create_employee_career_history_internal(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_job_title text,p_department text,p_employment_type text,p_start_date date,p_end_date date,p_summary text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user_id uuid; v_org_name text; v_location_name text; v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'career.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_start_date is null or (p_end_date is not null and p_end_date<p_start_date) or p_job_title is null or length(trim(p_job_title)) not between 1 and 160 or (p_department is not null and length(p_department)>120) or (p_summary is not null and length(p_summary)>2000) or p_employment_type not in ('permanent','fixed_term','temporary','intern','contractor') then raise exception 'invalid_career_history' using errcode='22023'; end if;
 select e.user_id,o.name,l.name into v_user_id,v_org_name,v_location_name from public.employees e join public.employee_locations el on el.employee_id=e.id join public.organizations o on o.id=e.organization_id join public.locations l on l.id=el.location_id and l.organization_id=e.organization_id where e.id=p_employee_id and e.organization_id=p_organization_id and el.location_id=p_location_id and private.can_access_location(p_location_id) and e.user_id is not null;
 if v_user_id is null then raise exception 'linked_employee_and_location_required' using errcode='22023'; end if;
 insert into public.employee_career_history(organization_id,organization_name,employee_id,employee_user_id,location_id,location_name,job_title,department,employment_type,start_date,end_date,summary,created_by)
 values(p_organization_id,v_org_name,p_employee_id,v_user_id,p_location_id,v_location_name,trim(p_job_title),nullif(trim(coalesce(p_department,'')),''),p_employment_type,p_start_date,p_end_date,nullif(trim(coalesce(p_summary,'')),''),(select auth.uid())) returning id into v_id;
 return v_id;
end; $$;
revoke all on function private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text) from public,anon;
grant execute on function private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text) to authenticated,service_role;