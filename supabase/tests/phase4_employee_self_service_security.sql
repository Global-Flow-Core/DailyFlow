-- Read-only assertions for employee self-service access.
do $$
begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='employees'
    and policyname='employees_select_authorized' and qual like '%user_id%auth.uid%') then
    raise exception 'employee_self_profile_policy_missing';
  end if;
  if not exists(select 1 from public.permissions where code='my_hr.read') then
    raise exception 'employee_self_service_permission_missing';
  end if;
  if not exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
    join public.permissions p on p.id=rp.permission_id where r.code='employee' and p.code='my_hr.read') then
    raise exception 'employee_role_self_service_permission_missing';
  end if;
  if has_table_privilege('authenticated','public.employees','UPDATE')
    or has_table_privilege('authenticated','public.employees','INSERT')
    or has_table_privilege('authenticated','public.employees','DELETE') then
    raise exception 'self_service_must_not_allow_employee_profile_mutation';
  end if;
end
$$;
select 'Phase 4C employee self-service security verified' as result;
