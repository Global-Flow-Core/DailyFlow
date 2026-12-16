-- Read-only security assertions for recruitment and employee contracts.
do $$
declare
 v_public regprocedure;
 v_private regprocedure;
 v_names text[] := array[
  'create_recruitment_job(uuid,uuid,text,text,text,text,date)',
  'create_recruitment_application(uuid,uuid,text,text,text,text)',
  'update_recruitment_application_stage(uuid,uuid,text,text)',
  'update_recruitment_job_status(uuid,uuid,text)',
  'create_employee_contract(uuid,uuid,uuid,text,text,date,date,text)',
  'update_employee_contract_status(uuid,uuid,text)'
 ];
 v_name text;
begin
 if not (select relrowsecurity from pg_class where oid='public.recruitment_jobs'::regclass)
  or not (select relrowsecurity from pg_class where oid='public.recruitment_applications'::regclass)
  or not (select relrowsecurity from pg_class where oid='public.employee_contracts'::regclass) then
  raise exception 'recruitment_contract_rls_missing';
 end if;

 if has_table_privilege('anon','public.recruitment_jobs','SELECT')
  or has_table_privilege('anon','public.recruitment_applications','SELECT')
  or has_table_privilege('anon','public.employee_contracts','SELECT')
  or has_table_privilege('authenticated','public.recruitment_jobs','INSERT')
  or has_table_privilege('authenticated','public.recruitment_jobs','UPDATE')
  or has_table_privilege('authenticated','public.recruitment_applications','INSERT')
  or has_table_privilege('authenticated','public.recruitment_applications','UPDATE')
  or has_table_privilege('authenticated','public.employee_contracts','INSERT')
  or has_table_privilege('authenticated','public.employee_contracts','UPDATE') then
  raise exception 'recruitment_contract_writes_must_use_rpcs';
 end if;

 if not has_table_privilege('authenticated','public.employee_contracts','SELECT')
  or not has_table_privilege('authenticated','public.recruitment_jobs','SELECT')
  or not has_table_privilege('authenticated','public.recruitment_applications','SELECT') then
  raise exception 'recruitment_contract_select_grants_missing';
 end if;

 if not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_contracts'
   and policyname='employee_contracts_read_authorized' and qual like '%employee_user_id%' and qual like '%contracts.hr.read%')
  or not exists(select 1 from pg_policies where schemaname='public' and tablename='recruitment_jobs'
   and policyname='recruitment_jobs_read_authorized')
  or not exists(select 1 from pg_policies where schemaname='public' and tablename='recruitment_applications'
   and policyname='recruitment_applications_read_authorized') then
  raise exception 'recruitment_contract_read_policies_missing';
 end if;

 if not exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
   join public.permissions p on p.id=rp.permission_id where r.code='employee' and p.code='contracts.read')
  or exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
   join public.permissions p on p.id=rp.permission_id where r.code='employee' and p.code in ('recruitment.read','recruitment.manage','contracts.hr.read','contracts.manage'))
  or not exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
   join public.permissions p on p.id=rp.permission_id where r.code='manager' and p.code='recruitment.manage')
  or not exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
   join public.permissions p on p.id=rp.permission_id where r.code='manager' and p.code='contracts.manage') then
  raise exception 'recruitment_contract_role_permissions_invalid';
 end if;

 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='employee_contracts'
  and column_name in ('salary','salary_amount','wage','compensation','notes')) then
  raise exception 'employee_contract_table_contains_sensitive_free_text_or_salary_columns';
 end if;

 foreach v_name in array v_names loop
  v_public := ('public.' || v_name)::regprocedure;
  v_private := ('private.' || replace(v_name,'(', '_internal('))::regprocedure;
  if (select prosecdef from pg_proc where oid=v_public)
   or has_function_privilege('anon',v_public,'EXECUTE')
   or not has_function_privilege('authenticated',v_public,'EXECUTE') then
   raise exception 'recruitment_contract_public_rpc_must_be_invoker: %',v_public;
  end if;
  if not (select prosecdef from pg_proc where oid=v_private)
   or not ((select proconfig from pg_proc where oid=v_private) @> array['search_path=""'])
   or has_function_privilege('anon',v_private,'EXECUTE')
   or not has_function_privilege('authenticated',v_private,'EXECUTE') then
   raise exception 'recruitment_contract_private_helper_invalid: %',v_private;
  end if;
 end loop;
end
$$;
select 'Phase 4E recruitment and contracts security verified' as result;
