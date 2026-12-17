-- Career profiles and recruitment are intentionally unavailable in DailyFlow core.
do $$
declare
  v_name text;
  v_functions text[] := array[
    'public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text)',
    'public.share_employee_career_profile(uuid,integer)',
    'public.revoke_employee_career_profile(uuid)',
    'public.submit_employee_review_dispute(uuid,text)',
    'public.respond_employee_review_dispute(uuid,text,boolean)',
    'public.create_recruitment_job(uuid,uuid,text,text,text,text,date)',
    'public.update_recruitment_job_status(uuid,uuid,text)',
    'public.create_recruitment_application(uuid,uuid,text,text,text,text)',
    'public.update_recruitment_application_stage(uuid,uuid,text,text)'
  ];
begin
  foreach v_name in array v_functions loop
    if has_function_privilege('authenticated',v_name::regprocedure,'EXECUTE')
       or has_function_privilege('anon',v_name::regprocedure,'EXECUTE') then
      raise exception 'deferred_feature_rpc_still_callable: %',v_name;
    end if;
  end loop;

  if has_table_privilege('authenticated','public.employee_career_history','SELECT')
     or has_table_privilege('authenticated','public.employee_career_shares','SELECT')
     or has_table_privilege('authenticated','public.employee_review_disputes','SELECT')
     or has_table_privilege('authenticated','public.recruitment_jobs','SELECT')
     or has_table_privilege('authenticated','public.recruitment_applications','SELECT') then
    raise exception 'deferred_feature_table_still_readable';
  end if;

  if exists(select 1 from pg_policies where schemaname='public'
      and tablename in ('employee_career_history','employee_career_shares','employee_review_disputes','recruitment_jobs','recruitment_applications')
      and cmd='SELECT') then
    raise exception 'deferred_feature_select_policy_still_exists';
  end if;

  if not has_table_privilege('authenticated','public.employee_contracts','SELECT') then
    raise exception 'employee_contracts_must_remain_available';
  end if;
end
$$;
select 'DailyFlow Talent features deferred; core HR and contracts preserved' as result;
