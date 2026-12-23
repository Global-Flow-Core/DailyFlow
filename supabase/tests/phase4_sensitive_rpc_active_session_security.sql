do $$
declare
  v_user_id uuid;
  v_session_id uuid;
  v_missing_session uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_guarded_count integer;
begin
  select s.user_id, s.id into v_user_id, v_session_id
  from auth.sessions s
  where s.not_after is null or s.not_after > now()
  order by s.updated_at desc
  limit 1;

  if v_session_id is null then
    raise exception 'No active auth session available for positive regression test';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub',v_user_id::text,'session_id',v_session_id::text,'role','authenticated')::text,
    true
  );
  if not private.has_active_auth_session() then
    raise exception 'A current session row was not accepted';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub',v_user_id::text,'session_id',v_missing_session::text,'role','authenticated')::text,
    true
  );
  if private.has_active_auth_session() then
    raise exception 'A revoked or unknown session was accepted';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub',v_user_id::text,'role','authenticated')::text,
    true
  );
  if private.has_active_auth_session() then
    raise exception 'A JWT without session_id was accepted';
  end if;

  select count(*) into v_guarded_count
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public'
    and p.proname in (
      'archive_organization_custom_role','promote_organization_member',
      'remove_member_location_assignment','save_organization_member_permission_overrides',
      'save_organization_role_permissions','terminate_employee'
    )
    and position('private.has_active_auth_session()' in pg_get_functiondef(p.oid)) > 0;

  if v_guarded_count <> 6 then
    raise exception 'Expected 6 protected RPCs, found %', v_guarded_count;
  end if;

  if has_function_privilege('anon','private.has_active_auth_session()','EXECUTE')
     or has_function_privilege('authenticated','private.has_active_auth_session()','EXECUTE') then
    raise exception 'Session validator must not be directly executable by client roles';
  end if;
end;
$$;
