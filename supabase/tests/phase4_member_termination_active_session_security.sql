do $$
declare
  v_definition text;
begin
  select pg_get_functiondef(
    'public.terminate_organization_member(uuid,uuid,text,date,text)'::regprocedure
  ) into v_definition;

  if position('private.has_active_auth_session()' in v_definition) = 0 then
    raise exception 'Organization membership termination lacks active-session validation';
  end if;

  if position('private.has_permission(p_organization_id' in v_definition) = 0 then
    raise exception 'Organization membership termination permission check is missing';
  end if;

  if has_function_privilege('anon','private.has_active_auth_session()','EXECUTE')
     or has_function_privilege('authenticated','private.has_active_auth_session()','EXECUTE') then
    raise exception 'Session validator must not be directly executable by client roles';
  end if;
end;
$$;
