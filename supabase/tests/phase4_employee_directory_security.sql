-- Read-only security assertions for the Phase 4A employee directory.
do $$
declare
  v_create regprocedure := 'public.create_employee(uuid,text,text,text,text,text,text,text,text,date,text,uuid[],uuid)'::regprocedure;
  v_status regprocedure := 'public.update_employee_status(uuid,uuid,text)'::regprocedure;
  v_definition text;
begin
  if not (select relrowsecurity from pg_class where oid='public.employees'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.employee_locations'::regclass) then
    raise exception 'employee_rls_must_be_enabled';
  end if;

  if has_table_privilege('anon','public.employees','SELECT')
     or has_table_privilege('anon','public.employee_locations','SELECT')
     or has_table_privilege('authenticated','public.employees','INSERT')
     or has_table_privilege('authenticated','public.employees','UPDATE')
     or has_table_privilege('authenticated','public.employees','DELETE')
     or has_table_privilege('authenticated','public.employee_locations','INSERT')
     or has_table_privilege('authenticated','public.employee_locations','UPDATE')
     or has_table_privilege('authenticated','public.employee_locations','DELETE')
     or not has_table_privilege('authenticated','public.employees','SELECT')
     or not has_table_privilege('authenticated','public.employee_locations','SELECT') then
    raise exception 'employee_table_grants_not_least_privilege';
  end if;

  foreach v_create in array array[v_create,v_status] loop
    if not (select prosecdef from pg_proc where oid=v_create)
       or not ((select proconfig from pg_proc where oid=v_create) @> array['search_path=""'])
       or has_function_privilege('anon',v_create,'EXECUTE')
       or not has_function_privilege('authenticated',v_create,'EXECUTE') then
      raise exception 'employee_rpc_security_configuration_invalid';
    end if;
    v_definition := pg_get_functiondef(v_create);
    if position('hr.manage' in v_definition)=0
       or position('private.can_access_location' in v_definition)=0 then
      raise exception 'employee_rpc_permission_checks_missing';
    end if;
  end loop;

  if not exists (
    select 1 from public.role_permissions rp
    join public.roles r on r.id=rp.role_id
    join public.permissions p on p.id=rp.permission_id
    where r.code='owner' and p.code='hr.manage'
  ) or not exists (
    select 1 from public.role_permissions rp
    join public.roles r on r.id=rp.role_id
    join public.permissions p on p.id=rp.permission_id
    where r.code='admin' and p.code='hr.manage'
  ) or exists (
    select 1 from public.role_permissions rp
    join public.roles r on r.id=rp.role_id
    join public.permissions p on p.id=rp.permission_id
    where r.code='manager' and p.code='hr.manage'
  ) then
    raise exception 'employee_role_permission_mapping_invalid';
  end if;
end
$$;
select 'Phase 4A employee directory security verified' as result;
