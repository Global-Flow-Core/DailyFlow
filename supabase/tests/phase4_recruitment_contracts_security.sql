-- Recruitment and employment contracts are available with explicit permissions and RLS.
do $$
begin
 if not (select relrowsecurity from pg_class where oid='public.employee_contracts'::regclass) then
  raise exception 'employee_contract_rls_missing';
 end if;
 if not has_table_privilege('authenticated','public.employee_contracts','SELECT')
  or has_table_privilege('anon','public.employee_contracts','SELECT') then
  raise exception 'employee_contract_select_grants_invalid';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_contracts'
   and policyname='employee_contracts_read_authorized' and qual like '%employees%' and qual like '%user_id%' and qual like '%contracts.hr.read%'
   and qual not like '%employee_user_id%') then
  raise exception 'employee_contract_read_policy_must_follow_current_employee_link';
 end if;
 if not has_table_privilege('authenticated','public.recruitment_jobs','SELECT')
  or not has_table_privilege('authenticated','public.recruitment_applications','SELECT')
  or has_table_privilege('anon','public.recruitment_jobs','SELECT')
  or has_table_privilege('anon','public.recruitment_applications','SELECT')
  or not exists(select 1 from pg_policies where schemaname='public' and tablename='recruitment_jobs' and policyname='recruitment_jobs_read_authorized')
  or not exists(select 1 from pg_policies where schemaname='public' and tablename='recruitment_applications' and policyname='recruitment_applications_read_authorized') then
  raise exception 'recruitment_rls_or_grants_invalid';
 end if;
 if has_function_privilege('authenticated','public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text)','EXECUTE') = false
  or has_function_privilege('authenticated','public.update_employee_contract_status(uuid,uuid,text)','EXECUTE') = false then
  raise exception 'employee_contract_rpcs_must_remain_available';
 end if;
 if not has_function_privilege('authenticated','public.create_recruitment_job(uuid,uuid,text,text,text,text,date)','EXECUTE')
  or not has_function_privilege('authenticated','public.create_recruitment_application(uuid,uuid,text,text,text,text)','EXECUTE')
  or not has_function_privilege('authenticated','public.update_recruitment_job_status(uuid,uuid,text)','EXECUTE')
  or not has_function_privilege('authenticated','public.update_recruitment_application_stage(uuid,uuid,text,text)','EXECUTE')
  or has_function_privilege('anon','public.create_recruitment_job(uuid,uuid,text,text,text,text,date)','EXECUTE') then
  raise exception 'recruitment_rpc_grants_invalid';
 end if;
end
$$;
select 'Recruitment and employee contracts protected by RLS and permissions' as result;
