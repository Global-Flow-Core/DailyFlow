do $test$
declare
  v_signature text;
  v_oid oid;
  v_definition text;
  v_signatures text[] := array[
    'private.share_employee_career_profile_internal(uuid,integer)',
    'private.revoke_employee_career_profile_internal(uuid)'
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
    if has_function_privilege('anon',v_oid,'execute') or has_function_privilege('authenticated',v_oid,'execute') then
      raise exception 'private_career_helper_exposed_to_client: %',v_signature;
    end if;
  end loop;
  if position('career.read' in pg_get_functiondef('private.share_employee_career_profile_internal(uuid,integer)'::regprocedure))=0
     or position('employee_user_id' in pg_get_functiondef('private.revoke_employee_career_profile_internal(uuid)'::regprocedure))=0 then
    raise exception 'existing_career_ownership_guards_missing';
  end if;
end;
$test$;
select 'Employee career profile sharing and revocation session guards verified' as result;