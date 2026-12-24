-- RLS helper functions must reject a revoked or unknown auth session.
do $$
declare
  v_user_id uuid;
  v_session_id uuid;
  v_org_id uuid;
  v_location_id uuid;
  v_missing_session uuid := '00000000-0000-4000-8000-000000000001'::uuid;
begin
  select s.user_id, s.id, o.id, l.id
    into v_user_id, v_session_id, v_org_id, v_location_id
  from auth.sessions s
  join public.organizations o on o.owner_user_id = s.user_id
  join public.locations l on l.organization_id = o.id
  where s.not_after is null or s.not_after > now()
  order by s.updated_at desc
  limit 1;

  if v_session_id is null then
    raise exception 'No active organization owner session available for regression test';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', v_user_id::text,
      'session_id', v_session_id::text,
      'role', 'authenticated'
    )::text,
    true
  );

  if not private.has_active_auth_session()
     or not private.is_org_owner(v_org_id)
     or not private.is_org_member(v_org_id)
     or not private.can_manage_org(v_org_id)
     or not private.has_permission(v_org_id, 'sales.read')
     or not private.can_access_location(v_location_id)
     or not private.is_active_org_member(v_org_id, v_user_id) then
    raise exception 'A live owner session lost expected organization access';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', v_user_id::text,
      'session_id', v_missing_session::text,
      'role', 'authenticated'
    )::text,
    true
  );

  if private.has_active_auth_session()
     or private.is_org_owner(v_org_id)
     or private.is_org_member(v_org_id)
     or private.can_manage_org(v_org_id)
     or private.has_permission(v_org_id, 'sales.read')
     or private.can_access_location(v_location_id)
     or private.is_active_org_member(v_org_id, v_user_id)
     or private.is_platform_admin() then
    raise exception 'A revoked or unknown session retained RLS helper access';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_user_id::text, 'role', 'authenticated')::text,
    true
  );

  if private.has_active_auth_session()
     or private.is_org_owner(v_org_id)
     or private.is_org_member(v_org_id)
     or private.can_manage_org(v_org_id)
     or private.has_permission(v_org_id, 'sales.read')
     or private.can_access_location(v_location_id)
     or private.is_active_org_member(v_org_id, v_user_id) then
    raise exception 'A JWT without session_id retained RLS helper access';
  end if;
end;
$$;

select 'RLS organization, permission and location helpers require a live auth session' as result;
