do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from pg_policies
  where schemaname='public'
    and tablename='employee_reviews'
    and cmd='SELECT'
    and 'authenticated'=any(roles);

  if v_count <> 1 then
    raise exception 'employee_reviews_authenticated_select_policy_count_%',v_count;
  end if;

  select count(*) into v_count
  from pg_policies
  where schemaname='public'
    and tablename='organization_custom_role_permissions'
    and 'authenticated'=any(roles);

  if v_count <> 4 then
    raise exception 'custom_role_permissions_policy_count_%',v_count;
  end if;

  select count(*) into v_count
  from pg_policies
  where schemaname='public'
    and tablename='organization_custom_role_permissions'
    and cmd='SELECT'
    and 'authenticated'=any(roles);

  if v_count <> 1 then
    raise exception 'custom_role_permissions_authenticated_select_policy_count_%',v_count;
  end if;

  select count(*) into v_count
  from pg_policies
  where schemaname='public'
    and tablename='organization_custom_roles'
    and 'authenticated'=any(roles);

  if v_count <> 4 then
    raise exception 'custom_roles_policy_count_%',v_count;
  end if;

  select count(*) into v_count
  from pg_policies
  where schemaname='public'
    and tablename='organization_custom_roles'
    and cmd='SELECT'
    and 'authenticated'=any(roles);

  if v_count <> 1 then
    raise exception 'custom_roles_authenticated_select_policy_count_%',v_count;
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname='public'
      and tablename in ('organization_custom_role_permissions','organization_custom_roles')
      and cmd='ALL'
      and 'authenticated'=any(roles)
  ) then
    raise exception 'custom_role_all_policies_must_be_split_by_command';
  end if;
end;
$$;

select 'Employee review and custom role policies are consolidated without broadening write access' as result;
