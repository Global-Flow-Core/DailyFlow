do $$
declare v_anon boolean; v_authenticated boolean; v_trigger_count integer;
begin
  select has_function_privilege('anon','private.capture_access_control_activity()','EXECUTE') into v_anon;
  select has_function_privilege('authenticated','private.capture_access_control_activity()','EXECUTE') into v_authenticated;
  if v_anon or v_authenticated then raise exception 'access_control_trigger_function_must_not_be_executable_by_api_roles'; end if;
  select count(*) into v_trigger_count
  from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname in ('member_locations','organization_member_permission_overrides','organization_role_permissions','organization_custom_role_permissions','organization_custom_roles','organization_role_permission_configs')
    and not t.tgisinternal and t.tgfoid='private.capture_access_control_activity()'::regprocedure;
  if v_trigger_count < 1 then raise exception 'access_control_activity_triggers_missing'; end if;
end $$;
select has_function_privilege('anon','private.capture_access_control_activity()','EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated','private.capture_access_control_activity()','EXECUTE') as authenticated_can_execute,
       count(*) filter (where not t.tgisinternal) as attached_trigger_count
from pg_trigger t where t.tgfoid='private.capture_access_control_activity()'::regprocedure;
