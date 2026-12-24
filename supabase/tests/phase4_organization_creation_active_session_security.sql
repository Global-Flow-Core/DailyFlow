-- Organization creation must reject revoked and session-less JWTs.
do $$
declare
  v_user_id uuid;
  v_missing_session uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_rejected boolean;
begin
  select s.user_id into v_user_id
  from auth.sessions s
  where s.not_after is null or s.not_after > now()
  order by s.updated_at desc
  limit 1;

  if v_user_id is null then
    raise exception 'No active auth session available for regression test';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_user_id::text, 'session_id', v_missing_session::text, 'role', 'authenticated')::text,
    true
  );

  v_rejected := false;
  begin
    perform * from public.create_organization_with_location(
      'Security regression test', null, 'CI', 'XOF', 'Africa/Abidjan',
      'Regression location', 'SEC-TEST', null, 'Abidjan'
    );
  exception when sqlstate '28000' then
    v_rejected := sqlerrm = 'active_auth_session_required';
  end;
  if not v_rejected then
    raise exception 'Organization creation did not reject an unknown auth session';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_user_id::text, 'role', 'authenticated')::text,
    true
  );

  v_rejected := false;
  begin
    perform * from public.create_organization_with_location(
      'Security regression test', null, 'CI', 'XOF', 'Africa/Abidjan',
      'Regression location', 'SEC-TEST', null, 'Abidjan'
    );
  exception when sqlstate '28000' then
    v_rejected := sqlerrm = 'active_auth_session_required';
  end;
  if not v_rejected then
    raise exception 'Organization creation did not reject a JWT without session_id';
  end if;
end;
$$;

select 'Organization creation requires a live auth session' as result;
