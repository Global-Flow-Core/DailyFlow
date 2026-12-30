-- Employees cannot receive employer-only, financial or subscription permissions
-- through base-role configuration or per-member permission overrides.
do $$
declare
  v_overrides text;
  v_roles text;
begin
  select pg_get_functiondef('public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[])'::regprocedure) into v_overrides;
  select pg_get_functiondef('public.save_organization_role_permissions(uuid,uuid,uuid[])'::regprocedure) into v_roles;

  if position('v_member_role_code=''employee''' in v_overrides)=0
     or position('career.employer.read' in v_overrides)=0
     or position('finance.manage' in v_overrides)=0
     or position('revenues.read' in v_overrides)=0 then
    raise exception 'employee_member_override_sensitive_permission_guard_missing';
  end if;
  if position('v_role_code=''employee''' in v_roles)=0
     or position('subscription.read' in v_roles)=0
     or position('career.employer.read' in v_roles)=0
     or position('finance.manage' in v_roles)=0 then
    raise exception 'employee_role_sensitive_permission_guard_missing';
  end if;
  if has_function_privilege('anon','public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[])','EXECUTE')
     or has_function_privilege('anon','public.save_organization_role_permissions(uuid,uuid,uuid[])','EXECUTE')
     or not has_function_privilege('authenticated','public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[])','EXECUTE')
     or not has_function_privilege('authenticated','public.save_organization_role_permissions(uuid,uuid,uuid[])','EXECUTE') then
    raise exception 'permission_management_rpc_grants_invalid';
  end if;
end
$$;

select 'Employee financial, subscription and employer-career permission boundaries verified' as result;
