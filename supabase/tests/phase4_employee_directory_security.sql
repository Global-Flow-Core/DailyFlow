-- Read-only security assertions for the Phase 4A employee directory.
do $$
declare
  v_create regprocedure := 'public.create_employee(uuid,text,text,text,text,text,text,text,text,date,text,uuid[],uuid)'::regprocedure;
  v_status regprocedure := 'public.update_employee_status(uuid,uuid,text)'::regprocedure;
  v_sensitive regprocedure := 'public.get_employee_sensitive_details(uuid)'::regprocedure;
  v_sensitive_internal regprocedure := 'private.get_employee_sensitive_details_internal(uuid)'::regprocedure;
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
     or has_table_privilege('authenticated','public.employees','SELECT')
     or not has_column_privilege('authenticated','public.employees','id','SELECT')
     or not has_column_privilege('authenticated','public.employees','first_name','SELECT')
     or not has_column_privilege('authenticated','public.employees','user_id','SELECT')
     or has_column_privilege('authenticated','public.employees','email','SELECT')
     or has_column_privilege('authenticated','public.employees','phone','SELECT')
     or has_column_privilege('authenticated','public.employees','notes','SELECT')
     or has_column_privilege('authenticated','public.employees','departure_reason','SELECT')
     or has_column_privilege('authenticated','public.employees','departure_date','SELECT')
     or has_column_privilege('authenticated','public.employees','departure_notes','SELECT')
     or has_column_privilege('authenticated','public.employees','departed_at','SELECT')
     or has_column_privilege('authenticated','public.employees','departed_by','SELECT')
     or not has_table_privilege('authenticated','public.employee_locations','SELECT') then
    raise exception 'employee_table_grants_not_least_privilege';
  end if;

  if (select prosecdef from pg_proc where oid=v_sensitive)
     or not ((select proconfig from pg_proc where oid=v_sensitive) @> array['search_path=""'])
     or has_function_privilege('anon',v_sensitive,'EXECUTE')
     or not has_function_privilege('authenticated',v_sensitive,'EXECUTE') then
    raise exception 'employee_sensitive_rpc_wrapper_security_invalid';
  end if;
  if not (select prosecdef from pg_proc where oid=v_sensitive_internal)
     or not ((select proconfig from pg_proc where oid=v_sensitive_internal) @> array['search_path=""'])
     or has_function_privilege('anon',v_sensitive_internal,'EXECUTE')
     or not has_function_privilege('authenticated',v_sensitive_internal,'EXECUTE') then
    raise exception 'employee_sensitive_rpc_internal_security_invalid';
  end if;
  if has_schema_privilege('anon','private','USAGE') then
    raise exception 'private_schema_must_not_be_exposed_to_anon';
  end if;
  v_definition := pg_get_functiondef(v_sensitive_internal);
  if position('has_active_auth_session' in v_definition)=0
     or position('hr.read' in v_definition)=0
     or position('hr.manage' in v_definition)=0
     or position('private.can_access_location' in v_definition)=0 then
    raise exception 'employee_sensitive_rpc_guards_missing';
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
select 'Employee directory operational columns and guarded PII access verified' as result;
