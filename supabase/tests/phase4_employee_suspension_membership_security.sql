do $$
declare
  v_definition text;
begin
  select pg_get_functiondef(
    'public.update_employee_status(uuid,uuid,text)'::regprocedure
  ) into v_definition;

  if position('private.has_active_auth_session()' in v_definition)=0 then
    raise exception 'Employee status update lacks active-session validation';
  end if;
  if position('set status=''suspended''' in lower(v_definition))=0 then
    raise exception 'Suspending an employee must suspend linked organization membership';
  end if;
  if position('set status=''active''' in lower(v_definition))=0 then
    raise exception 'Reactivating an employee must restore a suspended linked membership';
  end if;
  if position('private.has_permission(p_organization_id' in v_definition)=0 then
    raise exception 'HR permission check is missing';
  end if;
  if has_function_privilege('anon','public.update_employee_status(uuid,uuid,text)','EXECUTE') then
    raise exception 'Anonymous execution must remain disabled';
  end if;
end;
$$;
