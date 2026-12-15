-- Read-only security assertions for employer-managed departures and activity history.
do $$
declare
  v_member regprocedure := 'public.terminate_organization_member(uuid,uuid,text,date,text)'::regprocedure;
  v_employee regprocedure := 'public.terminate_employee(uuid,uuid,text,date,text)'::regprocedure;
  v_capture regprocedure := 'private.capture_activity_event()'::regprocedure;
  v_definition text;
  v_trigger_count integer;
begin
  if not (select relrowsecurity from pg_class where oid='public.activity_events'::regclass) then
    raise exception 'activity_events_rls_must_be_enabled';
  end if;
  if has_table_privilege('anon','public.activity_events','SELECT')
     or has_table_privilege('authenticated','public.activity_events','INSERT')
     or has_table_privilege('authenticated','public.activity_events','UPDATE')
     or has_table_privilege('authenticated','public.activity_events','DELETE')
     or not has_table_privilege('authenticated','public.activity_events','SELECT') then
    raise exception 'activity_events_grants_not_least_privilege';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='activity_events' and policyname='activity_events_select_authorized') then
    raise exception 'activity_events_visibility_policy_missing';
  end if;

  foreach v_member in array array[v_member,v_employee] loop
    if not (select prosecdef from pg_proc where oid=v_member)
       or not ((select proconfig from pg_proc where oid=v_member) @> array['search_path=""'])
       or has_function_privilege('anon',v_member,'EXECUTE')
       or not has_function_privilege('authenticated',v_member,'EXECUTE') then
      raise exception 'departure_rpc_security_configuration_invalid';
    end if;
    v_definition := pg_get_functiondef(v_member);
    if position('private.has_permission' in v_definition)=0
       or position('actor_role.code=''admin''' in v_definition)=0
       or position('private.is_org_owner' in v_definition)=0 then
      raise exception 'departure_rpc_employer_only_guard_missing';
    end if;
  end loop;

  if not (select prosecdef from pg_proc where oid=v_capture)
     or not ((select proconfig from pg_proc where oid=v_capture) @> array['search_path=""'])
     or has_function_privilege('authenticated',v_capture,'EXECUTE')
     or has_function_privilege('anon',v_capture,'EXECUTE') then
    raise exception 'activity_trigger_function_security_invalid';
  end if;

  select count(*) into v_trigger_count from pg_trigger
  where not tgisinternal and tgname like 'activity_capture_%';
  if v_trigger_count < 15 then raise exception 'activity_triggers_incomplete'; end if;

  if position('terminated' in pg_get_constraintdef(
    (select oid from pg_constraint where conrelid='public.organization_members'::regclass
      and conname='organization_members_status_check')
  ))=0 then
    raise exception 'member_terminated_status_missing';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='organization_members' and column_name='departure_reason')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='employees' and column_name='departure_reason') then
    raise exception 'departure_metadata_columns_missing';
  end if;
end
$$;
select 'Phase 4 departure and activity security verified' as result;
