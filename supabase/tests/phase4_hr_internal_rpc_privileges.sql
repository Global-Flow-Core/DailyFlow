-- Private implementation routines must not be directly executable by app users.
do $$
declare
  v_name text;
  v_signature text;
  v_oid regprocedure;
begin
  for v_name, v_signature in
    select * from (values
      ('create_recruitment_job_internal','private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date)'),
      ('update_recruitment_job_status_internal','private.update_recruitment_job_status_internal(uuid,uuid,text)'),
      ('create_recruitment_application_internal','private.create_recruitment_application_internal(uuid,uuid,text,text,text,text)'),
      ('update_recruitment_application_stage_internal','private.update_recruitment_application_stage_internal(uuid,uuid,text,text)'),
      ('create_employee_contract_internal','private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text)'),
      ('update_employee_contract_status_internal','private.update_employee_contract_status_internal(uuid,uuid,text)')
    ) as expected(name, signature)
  loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then raise exception 'missing_private_rpc: %', v_name; end if;
    if has_function_privilege('authenticated', v_oid, 'EXECUTE')
      or has_function_privilege('anon', v_oid, 'EXECUTE') then
      raise exception 'private_rpc_executable_by_client: %', v_name;
    end if;
  end loop;

  for v_signature in
    select signature from (values
      ('public.create_recruitment_job(uuid,uuid,text,text,text,text,date)'),
      ('public.update_recruitment_job_status(uuid,uuid,text)'),
      ('public.create_recruitment_application(uuid,uuid,text,text,text,text)'),
      ('public.update_recruitment_application_stage(uuid,uuid,text,text)'),
      ('public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text)'),
      ('public.update_employee_contract_status(uuid,uuid,text)')
    ) as wrappers(signature)
  loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then raise exception 'missing_public_rpc: %', v_signature; end if;
    if not (select prosecdef from pg_proc where oid=v_oid) then
      raise exception 'public_rpc_not_security_definer: %', v_signature;
    end if;
    if not has_function_privilege('authenticated', v_oid, 'EXECUTE') then
      raise exception 'public_rpc_not_executable_by_authenticated: %', v_signature;
    end if;
  end loop;
end
$$;
select 'HR and recruitment internal RPCs are private; authenticated public wrappers remain callable' as result;
