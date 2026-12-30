do $$
declare
  v_function regprocedure := 'public.terminate_employee(uuid,uuid,text,date,text)'::regprocedure;
  v_definition text := pg_get_functiondef(v_function);
begin
  if not (select prosecdef from pg_proc where oid=v_function)
     or not ((select proconfig from pg_proc where oid=v_function) @> array['search_path=""'])
     or has_function_privilege('anon',v_function,'EXECUTE')
     or not has_function_privilege('authenticated',v_function,'EXECUTE') then
    raise exception 'employee_termination_rpc_security_invalid';
  end if;
  if position('public.organization_members' in v_definition)=0
     or position('status=''terminated''' in v_definition)=0
     or position('v_employee_user_id' in v_definition)=0
     or position('protected_member_role' in v_definition)=0 then
    raise exception 'employee_termination_must_revoke_linked_membership';
  end if;
  if position('public.employees' in v_definition)=0
     or position('departure_reason' in v_definition)=0
     or position('departure_date' in v_definition)=0 then
    raise exception 'employee_hr_history_must_be_preserved';
  end if;
end
$$;
select 'Employee termination revokes linked membership and preserves HR history' as result;
