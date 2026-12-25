alter table public.employee_contracts drop column if exists notes;
drop function if exists public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text,text);
drop function if exists private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text,text);
create function private.create_employee_contract_internal(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_contract_type text,p_position_title text,p_start_date date,p_end_date date default null,p_reference text default null)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_user_id uuid; v_status text; v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'contracts.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_contract_type not in ('permanent','fixed_term','temporary','internship','contractor') or p_position_title is null or length(trim(p_position_title)) not between 1 and 160 or p_start_date is null or (p_end_date is not null and p_end_date<p_start_date) or (p_reference is not null and length(p_reference)>80) then raise exception 'invalid_employee_contract' using errcode='22023'; end if;
 select e.user_id into v_user_id from public.employees e join public.employee_locations el on el.employee_id=e.id where e.id=p_employee_id and e.organization_id=p_organization_id and el.location_id=p_location_id and e.user_id is not null and private.can_access_location(p_location_id);
 if v_user_id is null then raise exception 'linked_employee_and_location_required' using errcode='22023'; end if;
 v_status:=case when p_start_date>current_date then 'planned' when p_end_date is not null and p_end_date<current_date then 'expired' else 'active' end;
 insert into public.employee_contracts(organization_id,employee_id,employee_user_id,location_id,reference,contract_type,position_title,start_date,end_date,status,created_by)
 values(p_organization_id,p_employee_id,v_user_id,p_location_id,nullif(trim(coalesce(p_reference,'')),''),p_contract_type,trim(p_position_title),p_start_date,p_end_date,v_status,(select auth.uid()))
 returning id into v_id;
 return v_id;
end;
$$;
revoke all on function private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text) from public,anon;
grant execute on function private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text) to authenticated,service_role;
create function public.create_employee_contract(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_contract_type text,p_position_title text,p_start_date date,p_end_date date default null,p_reference text default null)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_employee_contract_internal(p_organization_id,p_employee_id,p_location_id,p_contract_type,p_position_title,p_start_date,p_end_date,p_reference); $$;
revoke all on function public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text) from public,anon;
grant execute on function public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text) to authenticated,service_role;
