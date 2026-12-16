-- Read-only assertions for Phase 4B HR operations.
do $$
declare
  v_proc regprocedure;
  v_expected regprocedure[] := array[
    'public.link_employee_account(uuid,uuid,uuid)'::regprocedure,
    'public.record_employee_attendance(uuid,uuid,uuid,text)'::regprocedure,
    'public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text)'::regprocedure,
    'public.review_employee_leave_request(uuid,uuid,text,text)'::regprocedure,
    'public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text)'::regprocedure
  ];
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

  foreach v_proc in array v_expected loop
    if not (select prosecdef from pg_proc where oid=v_proc)
       or not ((select proconfig from pg_proc where oid=v_proc) @> array['search_path=""'])
       or has_function_privilege('anon',v_proc,'EXECUTE')
       or not has_function_privilege('authenticated',v_proc,'EXECUTE') then
      raise exception 'hr_operation_rpc_security_configuration_invalid: %',v_proc;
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
