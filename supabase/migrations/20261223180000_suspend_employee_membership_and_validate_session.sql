create or replace function public.update_employee_status(
  p_organization_id uuid,
  p_employee_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_employee public.employees%rowtype;
begin
  if not private.has_active_auth_session() then
    raise exception 'active_auth_session_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id,'hr.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('active','on_leave','suspended') then
    raise exception 'invalid_employee_status' using errcode = '22023';
  end if;

  select e.* into v_employee
  from public.employees e
  where e.id=p_employee_id
    and e.organization_id=p_organization_id
    and e.status <> 'terminated'
  for update;

  if not found then
    raise exception 'employee_not_active' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.employee_locations el
    where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id
      and private.can_access_location(el.location_id)
  ) or exists (
    select 1 from public.employee_locations el
    where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id
      and not private.can_access_location(el.location_id)
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.employees
  set status=p_status, updated_at=now()
  where id=p_employee_id and organization_id=p_organization_id;

  if v_employee.user_id is not null then
    if p_status='suspended' then
      update public.organization_members
      set status='suspended', updated_at=now()
      where organization_id=p_organization_id
        and user_id=v_employee.user_id
        and status='active';
    elsif p_status in ('active','on_leave') then
      update public.organization_members
      set status='active', updated_at=now()
      where organization_id=p_organization_id
        and user_id=v_employee.user_id
        and status='suspended';
    end if;
  end if;
end;
$function$;

revoke all on function public.update_employee_status(uuid,uuid,text) from public;
revoke all on function public.update_employee_status(uuid,uuid,text) from anon;
grant execute on function public.update_employee_status(uuid,uuid,text) to authenticated;
