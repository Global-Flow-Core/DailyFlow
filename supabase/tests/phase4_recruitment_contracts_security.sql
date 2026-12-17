-- Recruitment is deferred; employment contracts remain part of DailyFlow core.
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
   and policyname='employee_contracts_read_authorized' and qual like '%employee_user_id%' and qual like '%contracts.hr.read%') then
  raise exception 'employee_contract_read_policy_missing';
 end if;
 if has_table_privilege('authenticated','public.recruitment_jobs','SELECT')
  or has_table_privilege('authenticated','public.recruitment_applications','SELECT')
  or exists(select 1 from pg_policies where schemaname='public' and tablename in ('recruitment_jobs','recruitment_applications') and cmd='SELECT') then
  raise exception 'recruitment_must_be_deferred';
 end if;
 if has_function_privilege('authenticated','public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text,text)','EXECUTE') = false
  or has_function_privilege('authenticated','public.update_employee_contract_status(uuid,uuid,text)','EXECUTE') = false then
  raise exception 'employee_contract_rpcs_must_remain_available';
 end if;
 if has_function_privilege('authenticated','public.create_recruitment_job(uuid,uuid,text,text,text,text,date)','EXECUTE')
  or has_function_privilege('authenticated','public.create_recruitment_application(uuid,uuid,text,text,text,text)','EXECUTE')
  or has_function_privilege('authenticated','public.update_recruitment_job_status(uuid,uuid,text)','EXECUTE')
  or has_function_privilege('authenticated','public.update_recruitment_application_stage(uuid,uuid,text,text)','EXECUTE') then
  raise exception 'recruitment_rpcs_must_be_disabled';
 end if;
end
$$;
select 'Recruitment deferred; employee contracts preserved' as result;
