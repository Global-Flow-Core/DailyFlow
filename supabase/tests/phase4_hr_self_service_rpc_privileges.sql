-- HR implementation RPCs must be private; public wrappers remain callable.
do $$
declare
  v_signature text;
  v_oid regprocedure;
begin
  for v_signature in
    select signature from (values
      ('private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text)'),
      ('private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text)'),
      ('private.create_employee_review_internal(uuid,uuid,uuid,date,date,integer,text,text,text)'),
      ('private.link_employee_account_internal(uuid,uuid,uuid)'),
      ('private.record_employee_attendance_internal(uuid,uuid,uuid,text)'),
      ('private.respond_employee_review_dispute_internal(uuid,text,boolean)'),
      ('private.review_employee_leave_request_internal(uuid,uuid,text,text)'),
      ('private.revoke_employee_career_profile_internal(uuid)'),
      ('private.share_employee_career_profile_internal(uuid,integer)'),
      ('private.submit_employee_review_dispute_internal(uuid,text)')
    ) expected(signature)
  loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then raise exception 'missing_private_hr_rpc: %',v_signature; end if;
    if has_function_privilege('authenticated',v_oid,'EXECUTE')
      or has_function_privilege('anon',v_oid,'EXECUTE') then
      raise exception 'private_hr_rpc_executable_by_client: %',v_signature;
    end if;
  end loop;

  for v_signature in
    select signature from (values
      ('public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text)'),
      ('public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text)'),
      ('public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text)'),
      ('public.link_employee_account(uuid,uuid,uuid)'),
      ('public.record_employee_attendance(uuid,uuid,uuid,text)'),
      ('public.respond_employee_review_dispute(uuid,text,boolean)'),
      ('public.review_employee_leave_request(uuid,uuid,text,text)'),
      ('public.revoke_employee_career_profile(uuid)'),
      ('public.share_employee_career_profile(uuid,integer)'),
      ('public.submit_employee_review_dispute(uuid,text)')
    ) expected(signature)
  loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then raise exception 'missing_public_hr_rpc: %',v_signature; end if;
    if not (select prosecdef from pg_proc where oid=v_oid) then
      raise exception 'public_hr_rpc_not_security_definer: %',v_signature;
    end if;
    if not has_function_privilege('authenticated',v_oid,'EXECUTE') then
      raise exception 'public_hr_rpc_not_executable_by_authenticated: %',v_signature;
    end if;
  end loop;
end
$$;
select 'HR private RPCs are inaccessible directly; public wrappers remain callable' as result;
