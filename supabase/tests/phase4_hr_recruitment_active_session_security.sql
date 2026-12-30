do $test$
declare
  v_signature text;
  v_oid oid;
  v_definition text;
  v_signatures text[] := array[
    'public.accept_employee_invitation(text)',
    'public.create_employee(uuid,text,text,text,text,text,text,text,text,date,text,uuid[],uuid)',
    'public.create_employee_invitation(uuid,text,uuid,text,uuid[],timestamptz)',
    'public.create_employee_invitation_by_contact(uuid,text,text,uuid,uuid,text,uuid[],timestamptz)',
    'public.create_employee_invitation_by_contact(uuid,text,text,uuid,text,uuid[],timestamptz)',
    'public.revoke_employee_invitation(uuid,uuid)',
    'private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text)',
    'private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text)',
    'private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text)',
    'private.create_employee_review_internal(uuid,uuid,uuid,date,date,integer,text,text,text)',
    'private.record_employee_attendance_internal(uuid,uuid,uuid,text)',
    'private.respond_employee_review_dispute_internal(uuid,text,boolean)',
    'private.review_employee_leave_request_internal(uuid,uuid,text,text)',
    'private.submit_employee_review_dispute_internal(uuid,text)',
    'private.update_employee_contract_status_internal(uuid,uuid,text)',
    'private.create_recruitment_application_internal(uuid,uuid,text,text,text,text)',
    'private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date)',
    'private.update_recruitment_application_stage_internal(uuid,uuid,text,text)',
    'private.update_recruitment_job_status_internal(uuid,uuid,text)'
  ];
begin
  foreach v_signature in array v_signatures loop
    v_oid:=to_regprocedure(v_signature);
    if v_oid is null then raise exception 'missing_function: %',v_signature; end if;
    v_definition:=pg_get_functiondef(v_oid);
    if position('private.has_active_auth_session()' in v_definition)=0 then
      raise exception 'active_session_guard_missing: %',v_signature;
    end if;
    if not exists(select 1 from pg_proc p where p.oid=v_oid and p.prosecdef and 'search_path=""'=any(p.proconfig)) then
      raise exception 'security_definer_or_empty_search_path_missing: %',v_signature;
    end if;
  end loop;

  if has_function_privilege('anon','private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text)','execute')
     or has_function_privilege('authenticated','private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text)','execute') then
    raise exception 'private_hr_helper_exposed_to_client';
  end if;

  if has_function_privilege('anon','public.accept_employee_invitation(text)','execute')
     or has_function_privilege('anon','public.create_employee(uuid,text,text,text,text,text,text,text,text,date,text,uuid[],uuid)','execute') then
    raise exception 'hr_rpc_exposed_to_anon';
  end if;

  if position('create_employee_contract_internal' in pg_get_functiondef('public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text)'::regprocedure))=0
     or position('create_employee_leave_request_internal' in pg_get_functiondef('public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text)'::regprocedure))=0
     or position('create_recruitment_job_internal' in pg_get_functiondef('public.create_recruitment_job(uuid,uuid,text,text,text,text,date)'::regprocedure))=0 then
    raise exception 'public_hr_wrappers_do_not_delegate_to_guarded_helpers';
  end if;
end;
$test$;
select 'HR, recruitment and invitation active-session safeguards verified' as result;