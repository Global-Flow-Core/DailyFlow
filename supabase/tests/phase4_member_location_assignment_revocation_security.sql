do $$
declare
  v_oid regprocedure := 'public.remove_member_location_assignment(uuid,uuid,uuid)'::regprocedure;
  v_definition text;
  v_trigger_exists boolean;
begin
  select pg_get_functiondef(v_oid) into v_definition;

  if not (select prosecdef from pg_proc where oid=v_oid) then
    raise exception 'location assignment removal must be SECURITY DEFINER';
  end if;

  if not exists (
    select 1 from pg_proc p, unnest(coalesce(p.proconfig, array[]::text[])) setting
    where p.oid=v_oid and setting='search_path=""'
  ) then
    raise exception 'location assignment removal must use an empty search_path';
  end if;

  if has_function_privilege('anon',v_oid,'EXECUTE') then
    raise exception 'anon must not execute location assignment removal';
  end if;

  if not has_function_privilege('authenticated',v_oid,'EXECUTE') then
    raise exception 'authenticated must be able to call the guarded RPC';
  end if;

  if position('private.can_manage_org' in v_definition)=0
     or position('member_must_keep_one_location' in v_definition)=0
     or position('admin_location_assignment_requires_owner' in v_definition)=0
     or position('delete from public.member_locations' in lower(v_definition))=0
     or position('l.is_active=true' in lower(v_definition))=0 then
    raise exception 'location assignment removal is missing authorization or active-location guards';
  end if;

  if position('l.is_active = true' in lower(pg_get_functiondef('private.can_access_location(uuid)'::regprocedure)))=0 then
    raise exception 'inactive locations must not remain accessible to ordinary assigned members';
  end if;

  select exists (
    select 1 from information_schema.triggers
    where event_object_schema='public'
      and event_object_table='member_locations'
      and trigger_name='activity_capture_member_locations'
      and event_manipulation='DELETE'
      and action_statement ilike '%capture_access_control_activity%'
  ) into v_trigger_exists;

  if not v_trigger_exists then
    raise exception 'member location removals must be captured in the activity log';
  end if;

  if not (select relrowsecurity from pg_class where oid='public.activity_events'::regclass) then
    raise exception 'activity_events must keep RLS enabled';
  end if;
end;
$$;

select 'Member location revocation permissions, last-location protection and activity audit verified' as result;
