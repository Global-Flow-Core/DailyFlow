do $test$
declare
  v_signature text;
  v_oid oid;
  v_definition text;
  v_signatures text[] := array[
    'private.link_employee_account_internal(uuid,uuid,uuid)',
    'public.assign_organization_custom_role(uuid,uuid,uuid)',
    'public.save_organization_custom_role(uuid,uuid,text,text,text,uuid[])'
  ];
begin
  foreach v_signature in array v_signatures loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then raise exception 'missing_function: %',v_signature; end if;
    v_definition := pg_get_functiondef(v_oid);
    if position('private.has_active_auth_session()' in v_definition)=0 then
      raise exception 'active_session_guard_missing: %',v_signature;
    end if;
    if position('SECURITY DEFINER' in upper(v_definition))=0
       or not exists(select 1 from pg_proc p where p.oid=v_oid and 'search_path=""'=any(p.proconfig)) then
      raise exception 'security_definer_or_empty_search_path_missing: %',v_signature;
    end if;
  end loop;

  if has_function_privilege('anon','private.link_employee_account_internal(uuid,uuid,uuid)','execute')
     or has_function_privilege('authenticated','private.link_employee_account_internal(uuid,uuid,uuid)','execute') then
    raise exception 'private_link_helper_exposed_to_client';
  end if;

  if has_function_privilege('anon','public.assign_organization_custom_role(uuid,uuid,uuid)','execute')
     or has_function_privilege('anon','public.save_organization_custom_role(uuid,uuid,text,text,text,uuid[])','execute') then
    raise exception 'custom_role_rpc_exposed_to_anon';
  end if;

  if not has_function_privilege('authenticated','public.assign_organization_custom_role(uuid,uuid,uuid)','execute')
     or not has_function_privilege('authenticated','public.save_organization_custom_role(uuid,uuid,text,text,text,uuid[])','execute') then
    raise exception 'authenticated_custom_role_rpc_grant_missing';
  end if;

  if position('hr.manage' in pg_get_functiondef('private.link_employee_account_internal(uuid,uuid,uuid)'::regprocedure))=0
     or position('is_org_owner' in pg_get_functiondef('public.assign_organization_custom_role(uuid,uuid,uuid)'::regprocedure))=0
     or position('is_org_owner' in pg_get_functiondef('public.save_organization_custom_role(uuid,uuid,text,text,text,uuid[])'::regprocedure))=0 then
    raise exception 'existing_authorization_guard_missing';
  end if;
end;
$test$;
select 'Sensitive employee linking and custom role RPC session guards verified' as result;