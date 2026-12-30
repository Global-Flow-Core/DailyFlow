create or replace function public.save_organization_role_permissions(
  p_organization_id uuid,
  p_role_id uuid,
  p_permission_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_role_code text;
  v_permission_count integer;
  v_distinct_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not private.is_org_owner(p_organization_id) then
    raise exception 'Only the organization owner can customize role permissions' using errcode = '42501';
  end if;

  select r.code into v_role_code
  from public.roles r
  where r.id = p_role_id;

  if v_role_code is null then
    raise exception 'Role not found' using errcode = '22023';
  end if;

  if v_role_code = 'owner' then
    raise exception 'The owner role cannot be customized' using errcode = '42501';
  end if;

  if coalesce(array_length(p_permission_ids, 1), 0) > 250 then
    raise exception 'Too many permissions supplied' using errcode = '22023';
  end if;

  select count(*), count(distinct permission_id)
    into v_permission_count, v_distinct_count
  from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id);

  if v_permission_count <> v_distinct_count then
    raise exception 'Duplicate permission identifiers are not allowed' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id)
    left join public.permissions p on p.id = requested.permission_id
    where p.id is null
  ) then
    raise exception 'One or more permissions do not exist' using errcode = '22023';
  end if;

  -- Employee access is always operational and self-service. Financial,
  -- company-admin and other-employee HR permissions cannot be granted even
  -- by a direct RPC call or a customized role configuration.
  if v_role_code = 'employee' and exists (
    select 1
    from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id)
    join public.permissions p on p.id = requested.permission_id
    where p.code = any (array[
      'dashboard.read',
      'reports.read',
      'finance.read',
      'finances.read',
      'finance.manage',
      'expenses.read',
      'expenses.manage',
      'revenues.read',
      'revenues.manage',
      'budgets.read',
      'budgets.manage',
      'invoices.read',
      'invoices.manage',
      'quotes.read',
      'quotes.manage',
      'subscription.read',
      'permissions.manage',
      'members.manage',
      'locations.manage',
      'organization.manage',
      'employees.read',
      'hr.read',
      'hr.manage',
      'contracts.hr.read',
      'contracts.manage',
      'recruitment.read',
      'recruitment.manage',
      'reviews.manage',
      'leaves.manage',
      'attendance.manage',
      'career.manage',
      'settings.read'
    ]::text[])
  ) then
    raise exception 'Restricted financial and administrative permissions cannot be granted to the employee role'
      using errcode = '42501';
  end if;

  insert into public.organization_role_permission_configs (
    organization_id, role_id, customized_at, customized_by
  )
  values (p_organization_id, p_role_id, now(), auth.uid())
  on conflict (organization_id, role_id)
  do update set customized_at = excluded.customized_at,
                customized_by = excluded.customized_by;

  delete from public.organization_role_permissions
  where organization_id = p_organization_id
    and role_id = p_role_id;

  insert into public.organization_role_permissions (
    organization_id, role_id, permission_id
  )
  select p_organization_id, p_role_id, requested.permission_id
  from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id);
end;
$function$;
