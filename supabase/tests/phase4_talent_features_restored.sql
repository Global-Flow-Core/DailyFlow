-- Verify Career and Recruitment are enabled with least-privilege access.
do $$
begin
 if not has_table_privilege('authenticated','public.employee_career_history','SELECT')
   or not has_table_privilege('authenticated','public.employee_career_shares','SELECT')
   or not has_table_privilege('authenticated','public.employee_review_disputes','SELECT')
   or not has_table_privilege('authenticated','public.recruitment_jobs','SELECT')
   or not has_table_privilege('authenticated','public.recruitment_applications','SELECT') then
   raise exception 'talent_authenticated_select_missing';
 end if;
 if has_table_privilege('anon','public.employee_career_history','SELECT')
   or has_table_privilege('anon','public.recruitment_jobs','SELECT') then
   raise exception 'talent_anon_table_access_must_be_revoked';
 end if;
 if not has_function_privilege('authenticated','public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text)','EXECUTE')
   or not has_function_privilege('authenticated','public.create_recruitment_job(uuid,uuid,text,text,text,text,date)','EXECUTE') then
   raise exception 'talent_authenticated_rpc_access_missing';
 end if;
 if has_function_privilege('anon','public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text)','EXECUTE')
   or has_function_privilege('anon','public.create_recruitment_job(uuid,uuid,text,text,text,text,date)','EXECUTE') then
   raise exception 'talent_anon_rpc_access_must_be_revoked';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_career_history' and policyname='employee_career_history_read_authorized')
   or not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_career_shares' and policyname='employee_career_shares_read_authorized')
   or not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_review_disputes' and policyname='employee_review_disputes_read_authorized')
   or not exists(select 1 from pg_policies where schemaname='public' and tablename='recruitment_jobs' and policyname='recruitment_jobs_read_authorized')
   or not exists(select 1 from pg_policies where schemaname='public' and tablename='recruitment_applications' and policyname='recruitment_applications_read_authorized') then
   raise exception 'talent_rls_policy_missing';
 end if;
 if (select count(*) from public.permissions where code in ('career.read','career.employer.read','career.manage','recruitment.read','recruitment.manage')) <> 5 then
   raise exception 'talent_permission_catalog_incomplete';
 end if;
end $$;
