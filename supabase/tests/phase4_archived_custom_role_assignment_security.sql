do $$
declare
  v_definition text;
  v_function regprocedure := 'public.archive_organization_custom_role(uuid,uuid)'::regprocedure;
begin
  select pg_get_functiondef(v_function) into v_definition;

  if not (select prosecdef from pg_proc where oid=v_function)
     or not ((select proconfig from pg_proc where oid=v_function) @> array['search_path=""'])
     or has_function_privilege('anon',v_function,'EXECUTE')
     or not has_function_privilege('authenticated',v_function,'EXECUTE') then
    raise exception 'custom_role_archive_rpc_security_configuration_invalid';
  end if;

  if position('custom_role_id = null' in v_definition)=0
     or position('custom_role_id = p_custom_role_id' in v_definition)=0
     or position('status = ''active''' in v_definition)=0
     or position('is_active = false' in v_definition)=0 then
    raise exception 'archive_must_clear_active_member_assignments_before_deactivation';
  end if;

  if position('private.is_org_owner(p_organization_id)' in v_definition)=0
     or position('for update' in lower(v_definition))=0 then
    raise exception 'custom_role_archive_owner_and_lock_guards_missing';
  end if;
end
$$;

select 'Archived custom roles clear active employee assignments and preserve base-role fallback' as result;
