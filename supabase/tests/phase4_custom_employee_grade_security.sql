-- Custom employee grades must be resolved centrally and remain owner-managed.
do $$
declare
  v_has_permission regprocedure;
  v_assign regprocedure;
  v_archive regprocedure;
  v_invite regprocedure;
  v_accept regprocedure;
  v_definition text;
begin
  v_has_permission := to_regprocedure('private.has_permission(uuid,text)');
  if v_has_permission is null then raise exception 'missing_permission_resolver'; end if;
  v_definition := pg_get_functiondef(v_has_permission);
  if position('custom_role_id' in v_definition)=0
    or position('organization_custom_role_permissions' in v_definition)=0
    or position('organization_member_permission_overrides' in v_definition)=0 then
    raise exception 'custom_grade_or_member_override_resolution_missing';
  end if;

  v_assign := to_regprocedure('public.assign_organization_custom_role(uuid,uuid,uuid)');
  v_archive := to_regprocedure('public.archive_organization_custom_role(uuid,uuid)');
  v_invite := to_regprocedure('public.create_employee_invitation_by_contact(uuid,text,text,uuid,uuid,text,uuid[],timestamp with time zone)');
  v_accept := to_regprocedure('public.accept_employee_invitation(text)');
  if v_assign is null or v_archive is null or v_invite is null or v_accept is null then
    raise exception 'custom_grade_rpc_missing';
  end if;

  foreach v_assign in array array[v_assign,v_archive,v_invite,v_accept] loop
    if not (select prosecdef from pg_proc where oid=v_assign) then
      raise exception 'custom_grade_rpc_not_security_definer: %', v_assign;
    end if;
    if has_function_privilege('anon',v_assign,'EXECUTE')
      or not has_function_privilege('authenticated',v_assign,'EXECUTE') then
      raise exception 'custom_grade_rpc_grants_mismatch: %', v_assign;
    end if;
  end loop;
end
$$;
select 'Custom grade resolver and owner-managed RPC security checks passed' as result;
