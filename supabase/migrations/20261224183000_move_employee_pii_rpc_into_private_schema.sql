-- Keep the privileged implementation outside the exposed API schema.
create or replace function private.get_employee_sensitive_details_internal(p_organization_id uuid)
returns table (
  employee_id uuid,
  email text,
  phone text,
  departure_reason text,
  departure_date date
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_active_auth_session() then
    raise exception 'active_auth_session_required' using errcode = '28000';
  end if;

  if not (
    private.has_permission(p_organization_id, 'hr.read')
    or private.has_permission(p_organization_id, 'hr.manage')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select e.id, e.email, e.phone, e.departure_reason, e.departure_date
  from public.employees e
  where e.organization_id = p_organization_id
    and exists (
      select 1
      from public.employee_locations el
      where el.organization_id = e.organization_id
        and el.employee_id = e.id
        and private.can_access_location(el.location_id)
    )
  order by e.last_name, e.first_name;
end;
$function$;

revoke all on function private.get_employee_sensitive_details_internal(uuid) from public, anon;
grant execute on function private.get_employee_sensitive_details_internal(uuid) to authenticated;

create or replace function public.get_employee_sensitive_details(p_organization_id uuid)
returns table (
  employee_id uuid,
  email text,
  phone text,
  departure_reason text,
  departure_date date
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select *
  from private.get_employee_sensitive_details_internal(p_organization_id);
$function$;

revoke all on function public.get_employee_sensitive_details(uuid) from public, anon;
grant execute on function public.get_employee_sensitive_details(uuid) to authenticated;

comment on function public.get_employee_sensitive_details(uuid) is
  'SECURITY INVOKER API wrapper; delegates to a private SECURITY DEFINER function that enforces active session, hr.read/hr.manage and location scope.';
