-- Read-only assertions for member grade promotion and its activity journal.
do $$
declare
  v_promote regprocedure := 'public.promote_organization_member(uuid,uuid,uuid,text)'::regprocedure;
  v_capture regprocedure := 'private.capture_member_activity_event()'::regprocedure;
  v_definition text;
begin
  if not (select prosecdef from pg_proc where oid=v_promote)
     or not ((select proconfig from pg_proc where oid=v_promote) @> array['search_path=""'])
     or has_function_privilege('anon',v_promote,'EXECUTE')
     or not has_function_privilege('authenticated',v_promote,'EXECUTE') then
    raise exception 'promotion_rpc_security_configuration_invalid';
  end if;

  v_definition := pg_get_functiondef(v_promote);
  if position('private.has_permission' in v_definition)=0
     or position('private.is_org_owner' in v_definition)=0
     or position('v_actor_role' in v_definition)=0
     or position('v_new_role_code' in v_definition)=0
     or position('self_promotion_not_allowed' in v_definition)=0 then
    raise exception 'promotion_rpc_authorization_guards_missing';
  end if;

  if not (select prosecdef from pg_proc where oid=v_capture)
     or not ((select proconfig from pg_proc where oid=v_capture) @> array['search_path=""'])
     or has_function_privilege('authenticated',v_capture,'EXECUTE')
     or has_function_privilege('anon',v_capture,'EXECUTE') then
    raise exception 'promotion_trigger_function_security_invalid';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid='public.organization_members'::regclass
      and tgname='activity_capture_members'
      and not tgisinternal
  ) then raise exception 'member_activity_trigger_missing'; end if;

  if not exists (
    select 1 from pg_class c where c.oid='public.activity_events'::regclass and c.relrowsecurity
  ) then raise exception 'activity_events_rls_disabled'; end if;

  if not exists (select 1 from public.roles where code='manager')
     or not exists (select 1 from public.roles where code='employee')
     or not exists (select 1 from public.roles where code='viewer') then
    raise exception 'standard_employee_grades_missing';
  end if;
end
$$;
select 'Member grade promotion and activity controls verified' as result;
