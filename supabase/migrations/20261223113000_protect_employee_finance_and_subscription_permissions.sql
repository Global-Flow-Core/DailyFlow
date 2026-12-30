create or replace function public.save_organization_member_permission_overrides(
  p_organization_id uuid,
  p_member_id uuid,
  p_grant_permission_ids uuid[],
  p_deny_permission_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_member_count integer;
  v_member_role_code text;
  v_grant_count integer;
  v_deny_count integer;
  v_grant_distinct integer;
  v_deny_distinct integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if not private.is_org_owner(p_organization_id) then
    raise exception 'Only the organization owner can customize member permissions' using errcode='42501';
  end if;

  select count(*), min(r.code)
    into v_member_count, v_member_role_code
  from public.organization_members m
  join public.roles r on r.id=m.role_id
  where m.id=p_member_id and m.organization_id=p_organization_id and m.status='active';
  if v_member_count <> 1 then
    raise exception 'Active organization member not found' using errcode='22023';
  end if;

  select count(*),count(distinct x)
    into v_grant_count,v_grant_distinct
  from unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) as t(x);
  select count(*),count(distinct x)
    into v_deny_count,v_deny_distinct
  from unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) as t(x);

  if v_grant_count > 250 or v_deny_count > 250
     or v_grant_count <> v_grant_distinct or v_deny_count <> v_deny_distinct then
    raise exception 'Invalid permission list' using errcode='22023';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) g(id)
    join unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) d(id) on d.id=g.id
  ) then
    raise exception 'A permission cannot be granted and denied together' using errcode='22023';
  end if;
  if exists (
    select 1 from (
      select unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) as id
      union
      select unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) as id
    ) requested
    left join public.permissions p on p.id=requested.id
    where p.id is null
  ) then
    raise exception 'Unknown permission identifier' using errcode='22023';
  end if;
  if exists (
    select 1 from public.permissions p
    where p.id=any(coalesce(p_grant_permission_ids,array[]::uuid[]) || coalesce(p_deny_permission_ids,array[]::uuid[]))
      and p.code=any(array['permissions.manage','members.manage','organization.manage','locations.manage','subscription.read','subscription.manage']::text[])
  ) then
    raise exception 'Core administration permissions cannot be overridden' using errcode='42501';
  end if;
  if v_member_role_code='employee' and exists (
    select 1 from public.permissions p
    where p.id=any(coalesce(p_grant_permission_ids,array[]::uuid[]) || coalesce(p_deny_permission_ids,array[]::uuid[]))
      and p.code=any(array[
        'career.employer.read','finance.read','finances.read','finance.manage',
        'budgets.read','budgets.manage','expenses.read','expenses.manage',
        'revenues.read','revenues.manage'
      ]::text[])
  ) then
    raise exception 'Sensitive employer and financial permissions cannot be overridden for employees' using errcode='42501';
  end if;

  delete from public.organization_member_permission_overrides
  where organization_id=p_organization_id and member_id=p_member_id;

  insert into public.organization_member_permission_overrides
    (organization_id,member_id,permission_id,effect,created_by)
  select p_organization_id,p_member_id,x,'grant',auth.uid()
  from unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) as t(x);

  insert into public.organization_member_permission_overrides
    (organization_id,member_id,permission_id,effect,created_by)
  select p_organization_id,p_member_id,x,'deny',auth.uid()
  from unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) as t(x);
end;
$function$;

create or replace function public.save_organization_role_permissions(
  p_organization_id uuid,
  p_role_id uuid,
  p_permission_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_role_code text;
  v_permission_count integer;
  v_distinct_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if not private.is_org_owner(p_organization_id) then raise exception 'Only the organization owner can customize role permissions' using errcode='42501'; end if;
  select r.code into v_role_code from public.roles r where r.id=p_role_id;
  if v_role_code is null then raise exception 'Role not found' using errcode='22023'; end if;
  if v_role_code='owner' then raise exception 'The owner role cannot be customized' using errcode='42501'; end if;
  if coalesce(array_length(p_permission_ids,1),0)>250 then raise exception 'Too many permissions supplied' using errcode='22023'; end if;
  select count(*),count(distinct permission_id) into v_permission_count,v_distinct_count
  from unnest(coalesce(p_permission_ids,array[]::uuid[])) as requested(permission_id);
  if v_permission_count<>v_distinct_count then raise exception 'Duplicate permission identifiers are not allowed' using errcode='22023'; end if;
  if exists(select 1 from unnest(coalesce(p_permission_ids,array[]::uuid[])) requested(permission_id)
            left join public.permissions p on p.id=requested.permission_id where p.id is null)
  then raise exception 'One or more permissions do not exist' using errcode='22023'; end if;
  if exists(select 1 from unnest(coalesce(p_permission_ids,array[]::uuid[])) requested(permission_id)
            join public.permissions p on p.id=requested.permission_id
            where p.code=any(array['permissions.manage','members.manage','organization.manage','locations.manage']::text[]))
  then raise exception 'Core organization administration permissions cannot be assigned through a customizable role' using errcode='42501'; end if;
  if v_role_code='employee' and exists(
    select 1 from unnest(coalesce(p_permission_ids,array[]::uuid[])) requested(permission_id)
    join public.permissions p on p.id=requested.permission_id
    where p.code=any(array[
      'subscription.read','subscription.manage','career.employer.read',
      'finance.read','finances.read','finance.manage',
      'budgets.read','budgets.manage','expenses.read','expenses.manage',
      'revenues.read','revenues.manage'
    ]::text[])
  ) then
    raise exception 'Sensitive employer and financial permissions cannot be assigned to the employee role' using errcode='42501';
  end if;
  insert into public.organization_role_permission_configs(organization_id,role_id,customized_at,customized_by)
  values(p_organization_id,p_role_id,now(),auth.uid())
  on conflict(organization_id,role_id) do update
    set customized_at=excluded.customized_at,customized_by=excluded.customized_by;
  delete from public.organization_role_permissions where organization_id=p_organization_id and role_id=p_role_id;
  insert into public.organization_role_permissions(organization_id,role_id,permission_id)
  select p_organization_id,p_role_id,requested.permission_id
  from unnest(coalesce(p_permission_ids,array[]::uuid[])) requested(permission_id);
end;
$function$;

revoke all on function public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[]) from public,anon;
grant execute on function public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[]) to authenticated;
revoke all on function public.save_organization_role_permissions(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.save_organization_role_permissions(uuid,uuid,uuid[]) to authenticated;
