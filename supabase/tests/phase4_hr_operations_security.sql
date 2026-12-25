-- Read-only assertions for Phase 4B HR operations.
-- Public RPCs are thin SECURITY DEFINER entry points because their private
-- implementation helpers are intentionally not executable by app roles.
do $$
declare
  v_public regprocedure;
  v_private regprocedure;
  v_definition text;
  v_names text[] := array[
    'link_employee_account(uuid,uuid,uuid)',
    'record_employee_attendance(uuid,uuid,uuid,text)',
    'create_employee_leave_request(uuid,uuid,uuid,text,date,date,text)',
    'review_employee_leave_request(uuid,uuid,text,text)',
    'create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text)'
  ];
  v_name text;
begin
  if not (select relrowsecurity from pg_class where oid='public.employee_attendance'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.employee_leave_requests'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.employee_reviews'::regclass) then
    raise exception 'hr_operation_rls_must_be_enabled';
  end if;

  if has_table_privilege('anon','public.employee_attendance','SELECT')
     or has_table_privilege('anon','public.employee_leave_requests','SELECT')
     or has_table_privilege('anon','public.employee_reviews','SELECT')
     or has_table_privilege('authenticated','public.employee_attendance','INSERT')
     or has_table_privilege('authenticated','public.employee_attendance','UPDATE')
     or has_table_privilege('authenticated','public.employee_leave_requests','INSERT')
     or has_table_privilege('authenticated','public.employee_leave_requests','UPDATE')
     or has_table_privilege('authenticated','public.employee_reviews','INSERT')
     or has_table_privilege('authenticated','public.employee_reviews','UPDATE')
     or not has_table_privilege('authenticated','public.employee_attendance','SELECT')
     or not has_table_privilege('authenticated','public.employee_leave_requests','SELECT')
     or not has_table_privilege('authenticated','public.employee_reviews','SELECT') then
    raise exception 'hr_operation_table_grants_not_least_privilege';
  end if;

  foreach v_name in array v_names loop
    v_public := ('public.' || v_name)::regprocedure;
    v_private := ('private.' || replace(v_name,'(', '_internal('))::regprocedure;
    if not (select prosecdef from pg_proc where oid=v_public)
       or not ((select proconfig from pg_proc where oid=v_public) @> array['search_path=""'])
       or has_function_privilege('anon',v_public,'EXECUTE')
       or not has_function_privilege('authenticated',v_public,'EXECUTE') then
      raise exception 'hr_public_rpc_must_be_restricted_definer_wrapper: %',v_public;
    end if;
    v_definition := pg_get_functiondef(v_public);
    if position(split_part(v_private::text,'(',1) in v_definition)=0 then
      raise exception 'hr_public_rpc_must_only_forward_to_private_helper: %',v_public;
    end if;
    if not (select prosecdef from pg_proc where oid=v_private)
       or not ((select proconfig from pg_proc where oid=v_private) @> array['search_path=""'])
       or has_function_privilege('anon',v_private,'EXECUTE')
       or has_function_privilege('authenticated',v_private,'EXECUTE') then
      raise exception 'hr_private_helper_security_configuration_invalid: %',v_private;
    end if;
    if position('auth.uid()' in pg_get_functiondef(v_private))=0 then
      raise exception 'hr_private_helper_missing_authentication_guard: %',v_private;
    end if;
  end loop;

  if not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_attendance' and policyname='employee_attendance_read_authorized' and qual like '%auth.uid%')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_leave_requests' and policyname='employee_leave_read_authorized' and qual like '%auth.uid%')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_reviews' and policyname='employee_reviews_read_authorized' and qual like '%auth.uid%') then
    raise exception 'hr_self_service_read_policies_missing';
  end if;

  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='employees' and column_name='user_id')
     or not exists(select 1 from pg_indexes where schemaname='public' and indexname='employees_org_user_unique') then
    raise exception 'employee_account_link_missing_or_not_unique';
  end if;
end
$$;
select 'Phase 4B HR operations security verified' as result;
