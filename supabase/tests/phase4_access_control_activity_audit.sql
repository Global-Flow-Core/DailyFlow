do $$
declare
  v_function regprocedure := 'private.capture_access_control_activity()'::regprocedure;
  v_definition text;
  v_expected text[] := array[
    'activity_capture_member_locations',
    'activity_capture_member_permission_overrides',
    'activity_capture_role_permissions',
    'activity_capture_custom_role_permissions',
    'activity_capture_custom_roles',
    'activity_capture_role_permission_configs'
  ];
  v_name text;
begin
  select pg_get_functiondef(v_function) into v_definition;
  if not (select prosecdef from pg_proc where oid=v_function)
     or not ((select proconfig from pg_proc where oid=v_function) @> array['search_path=""']) then
    raise exception 'access_activity_trigger_function_security_invalid';
  end if;
  foreach v_name in array v_expected loop
    if not exists (
      select 1 from pg_trigger t
      where t.tgname=v_name and not t.tgisinternal
    ) then
      raise exception 'missing_access_activity_trigger: %',v_name;
    end if;
  end loop;
  if position('insert into public.activity_events' in lower(v_definition))=0
     or position('visibility' in lower(v_definition))=0 then
    raise exception 'access_activity_event_insert_missing';
  end if;
end
$$;
select 'Member location and permission changes are captured in management activity events' as result;
