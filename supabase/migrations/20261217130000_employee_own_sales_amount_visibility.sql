-- Let employees see only the value of their own sales by default.
-- Company-wide financial permissions remain separately grantable by the owner.
insert into public.permissions (code, name, description)
values (
  'sales.own_amounts.read',
  'Voir le total de ses ventes',
  'Consulter le montant et le nombre de produits de ses propres ventes uniquement'
)
on conflict (code) do update
set name = excluded.name, description = excluded.description;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'employee'
  and p.code = 'sales.own_amounts.read'
on conflict do nothing;

-- Keep hard system-administration permissions protected, but allow the owner to
-- explicitly grant selected financial permissions (expenses, invoices, budgets,
-- company finance, etc.) to a role when appropriate.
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
  select r.code into v_role_code from public.roles r where r.id = p_role_id;
  if v_role_code is null then raise exception 'Role not found' using errcode = '22023'; end if;
  if v_role_code = 'owner' then raise exception 'The owner role cannot be customized' using errcode = '42501'; end if;
  if coalesce(array_length(p_permission_ids, 1), 0) > 250 then
    raise exception 'Too many permissions supplied' using errcode = '22023';
  end if;
  select count(*), count(distinct permission_id) into v_permission_count, v_distinct_count
  from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id);
  if v_permission_count <> v_distinct_count then
    raise exception 'Duplicate permission identifiers are not allowed' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id)
    left join public.permissions p on p.id = requested.permission_id where p.id is null
  ) then raise exception 'One or more permissions do not exist' using errcode = '22023'; end if;

  if exists (
    select 1
    from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id)
    join public.permissions p on p.id = requested.permission_id
    where p.code = any (array[
      'permissions.manage','members.manage','organization.manage','locations.manage'
    ]::text[])
  ) then
    raise exception 'Core organization administration permissions cannot be assigned through a customizable role'
      using errcode = '42501';
  end if;

  insert into public.organization_role_permission_configs (
    organization_id, role_id, customized_at, customized_by
  ) values (p_organization_id, p_role_id, now(), auth.uid())
  on conflict (organization_id, role_id)
  do update set customized_at = excluded.customized_at, customized_by = excluded.customized_by;

  delete from public.organization_role_permissions
  where organization_id = p_organization_id and role_id = p_role_id;

  insert into public.organization_role_permissions (organization_id, role_id, permission_id)
  select p_organization_id, p_role_id, requested.permission_id
  from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id);
end;
$function$;

create or replace function public.get_own_sales_amount_rows(
  p_organization_id uuid,
  p_location_id uuid
)
returns table (
  id uuid,
  sale_number text,
  status text,
  currency character,
  total_minor bigint,
  sold_at timestamptz,
  created_at timestamptz,
  item_count bigint
)
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null
     or not private.has_permission(p_organization_id, 'sales.read')
     or not private.has_permission(p_organization_id, 'sales.own_amounts.read')
     or not private.can_access_location(p_location_id)
  then
    raise exception 'Not allowed to view personal sales totals' using errcode = '42501';
  end if;

  return query
  select s.id,
         s.sale_number,
         s.status,
         s.currency,
         case when s.status = 'completed' then s.total_minor else null end,
         s.sold_at,
         s.created_at,
         count(si.id)
  from public.sales s
  left join public.sale_items si
    on si.sale_id = s.id
   and si.organization_id = s.organization_id
   and si.location_id = s.location_id
  where s.organization_id = p_organization_id
    and s.location_id = p_location_id
    and s.created_by = auth.uid()
  group by s.id
  order by coalesce(s.sold_at, s.created_at) desc
  limit 50;
end;
$function$;

revoke all on function public.get_own_sales_amount_rows(uuid, uuid) from public, anon;
grant execute on function public.get_own_sales_amount_rows(uuid, uuid) to authenticated;
