do $$
declare
  v_member regprocedure := 'public.terminate_organization_member(uuid,uuid,text,date,text)'::regprocedure;
  v_employee regprocedure := 'public.terminate_employee(uuid,uuid,text,date,text)'::regprocedure;
  v_member_definition text := pg_get_functiondef(v_member);
  v_employee_definition text := pg_get_functiondef(v_employee);
begin
  if not (select prosecdef from pg_proc where oid=v_member)
     or not ((select proconfig from pg_proc where oid=v_member) @> array['search_path=""'])
     or has_function_privilege('anon',v_member,'EXECUTE')
     or not has_function_privilege('authenticated',v_member,'EXECUTE') then
    raise exception 'member_termination_rpc_security_invalid';
  end if;

  if position('private.has_active_auth_session()' in v_member_definition)=0
     or position('private.has_permission(p_organization_id' in v_member_definition)=0
     or position('actor_role.code=''admin''' in v_member_definition)=0
     or position('self_termination_not_allowed' in v_member_definition)=0 then
    raise exception 'member_termination_access_guards_missing';
  end if;

  if position('update public.employees' in v_member_definition)=0
     or position('user_id=v_member.user_id' in v_member_definition)=0
     or position('status=''terminated''' in v_member_definition)=0
     or position('departure_reason=p_reason' in v_member_definition)=0
     or position('departure_date=p_departure_date' in v_member_definition)=0
     or position('departure_notes=nullif' in v_member_definition)=0
     or position('departed_by=(select auth.uid())' in v_member_definition)=0 then
    raise exception 'member_termination_must_sync_linked_employee_departure';
  end if;

  if not (select prosecdef from pg_proc where oid=v_employee)
     or not ((select proconfig from pg_proc where oid=v_employee) @> array['search_path=""'])
     or has_function_privilege('anon',v_employee,'EXECUTE')
     or not has_function_privilege('authenticated',v_employee,'EXECUTE') then
    raise exception 'employee_termination_rpc_security_invalid';
  end if;

  if position('for update of m' in v_employee_definition)=0
     or position('user_id is not distinct from v_employee_user_id' in v_employee_definition)=0
     or position('employee_link_changed_retry' in v_employee_definition)=0 then
    raise exception 'employee_termination_lock_order_or_link_guard_missing';
  end if;
end;
$$;

select 'Member and employee termination keep HR records synchronized with consistent row-lock order' as result;
