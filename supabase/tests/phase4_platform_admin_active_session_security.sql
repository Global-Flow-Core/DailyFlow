-- Platform administrator privilege lookups must reject stale or session-less JWTs.
do $$
declare
  v_user_id uuid;
  v_missing_session uuid := '00000000-0000-4000-8000-000000000002'::uuid;
  v_level text;
  v_definition text;
begin
  select s.user_id into v_user_id
  from auth.sessions s
  where s.not_after is null or s.not_after > now()
  order by s.updated_at desc
  limit 1;

  if v_user_id is null then
    raise exception 'No active auth session available for regression test';
  end if;

  select pg_get_functiondef('private.current_platform_admin_level()'::regprocedure)
  into v_definition;

  if v_definition not ilike '%has_active_auth_session%' then
    raise exception 'Platform administrator helper is missing its live-session guard';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub',v_user_id::text,'session_id',v_missing_session::text,'role','authenticated')::text,
    true
  );
  v_level := private.current_platform_admin_level();
  if v_level is not null then
    raise exception 'Unknown auth session retained platform administrator level';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub',v_user_id::text,'role','authenticated')::text,
    true
  );
  v_level := private.current_platform_admin_level();
  if v_level is not null then
    raise exception 'JWT without session_id retained platform administrator level';
  end if;
end;
$$;

select 'Platform administrator level requires a live auth session' as result;
