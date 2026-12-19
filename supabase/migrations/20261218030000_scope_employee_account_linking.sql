-- Restrict HR account linking to employees whose assigned locations
-- are all within the acting manager's location scope.
create or replace function private.link_employee_account_internal(
  p_organization_id uuid,
  p_employee_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;

  if not private.has_permission(p_organization_id, 'hr.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;

  if not exists (
    select 1
    from public.employees e
    where e.id = p_employee_id
      and e.organization_id = p_organization_id
      and e.status <> 'terminated'
  ) then
    raise exception 'employee_not_found' using errcode='P0002';
  end if;

  if not exists (
    select 1
    from public.employee_locations el
    where el.employee_id = p_employee_id
      and el.organization_id = p_organization_id
  ) or exists (
    select 1
    from public.employee_locations el
    where el.employee_id = p_employee_id
      and el.organization_id = p_organization_id
      and not private.can_access_location(el.location_id)
  ) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  if not exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = p_user_id
      and m.status = 'active'
  ) then
    raise exception 'active_member_required' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.employees e
    where e.organization_id = p_organization_id
      and e.user_id = p_user_id
      and e.id <> p_employee_id
  ) then
    raise exception 'employee_account_already_linked' using errcode='23505';
  end if;

  update public.employees
  set user_id = p_user_id, updated_at = now()
  where id = p_employee_id
    and organization_id = p_organization_id;
end;
$function$;
