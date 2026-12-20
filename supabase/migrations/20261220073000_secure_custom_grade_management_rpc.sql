-- Owner-only, organization-scoped custom grade management.
create or replace function public.save_organization_custom_role(
  p_organization_id uuid,
  p_custom_role_id uuid,
  p_name text,
  p_code text,
  p_description text,
  p_permission_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_role_id uuid;
begin
  if auth.uid() is null or not private.is_org_owner(p_organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_name is null or length(btrim(p_name)) not between 2 and 80
     or p_code is null or p_code !~ '^[a-z][a-z0-9_]{1,47}$'
     or coalesce(array_length(p_permission_ids, 1), 0) > 250
     or exists (select 1 from unnest(coalesce(p_permission_ids, '{}'::uuid[])) x group by x having count(*) > 1) then
    raise exception 'invalid custom grade' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.permissions p
    where p.id = any(coalesce(p_permission_ids, '{}'::uuid[]))
      and p.code in ('permissions.manage','members.manage','organization.manage','subscription.read','locations.manage','career.employer.read','dashboard.read','finance.read','finances.read','finance.manage','budgets.read','budgets.manage','expenses.read','expenses.manage','revenues.read','revenues.manage')
  ) then
    raise exception 'protected permission' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_permission_ids, '{}'::uuid[])) x
    left join public.permissions p on p.id=x
    where p.id is null
  ) then
    raise exception 'unknown permission' using errcode = '22023';
  end if;

  if p_custom_role_id is null then
    insert into public.organization_custom_roles(organization_id,name,code,description,created_by)
    values (p_organization_id,btrim(p_name),p_code,nullif(btrim(coalesce(p_description,'')),''),auth.uid())
    returning id into v_role_id;
  else
    update public.organization_custom_roles
       set name=btrim(p_name), code=p_code,
           description=nullif(btrim(coalesce(p_description,'')),''),
           updated_at=now()
     where id=p_custom_role_id and organization_id=p_organization_id and is_active=true
     returning id into v_role_id;
    if v_role_id is null then
      raise exception 'custom grade not found or archived' using errcode = 'P0002';
    end if;
  end if;

  delete from public.organization_custom_role_permissions
   where organization_id=p_organization_id and custom_role_id=v_role_id;
  insert into public.organization_custom_role_permissions(organization_id,custom_role_id,permission_id)
  select p_organization_id,v_role_id,x
  from unnest(coalesce(p_permission_ids, '{}'::uuid[])) x;
  return v_role_id;
end;
$function$;

create or replace function public.assign_organization_custom_role(
  p_organization_id uuid,
  p_member_id uuid,
  p_custom_role_id uuid
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not private.is_org_owner(p_organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.organization_custom_roles cr
    where cr.id=p_custom_role_id and cr.organization_id=p_organization_id and cr.is_active=true
  ) then
    raise exception 'custom grade unavailable' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.organization_members m
    join public.roles r on r.id=m.role_id
    where m.id=p_member_id and m.organization_id=p_organization_id
      and m.status='active' and r.code='employee'
  ) then
    raise exception 'only active employee memberships can receive a custom grade' using errcode = '22023';
  end if;
  update public.organization_members
     set custom_role_id=p_custom_role_id
   where id=p_member_id and organization_id=p_organization_id and status='active';
end;
$function$;

revoke all on function public.save_organization_custom_role(uuid,uuid,text,text,text,uuid[]) from public, anon;
grant execute on function public.save_organization_custom_role(uuid,uuid,text,text,text,uuid[]) to authenticated;
revoke all on function public.assign_organization_custom_role(uuid,uuid,uuid) from public, anon;
grant execute on function public.assign_organization_custom_role(uuid,uuid,uuid) to authenticated;
