do $migration$
declare
  v_signature text;
  v_oid oid;
  v_definition text;
  v_updated text;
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
    if v_oid is null then raise exception 'required_function_missing: %',v_signature; end if;
    v_definition:=pg_get_functiondef(v_oid);
    if position('private.has_active_auth_session()' in v_definition)>0 then continue; end if;
    v_updated:=regexp_replace(
      v_definition,
      E'\\mBEGIN\\M',
      E'BEGIN\n  if not private.has_active_auth_session() then\n    raise exception ''active_auth_session_required'' using errcode = ''28000'';\n  end if;\n',
      1,1,'i'
    );
    if v_updated=v_definition then raise exception 'could_not_insert_session_guard: %',v_signature; end if;
    execute v_updated;
  end loop;
end;
$migration$;