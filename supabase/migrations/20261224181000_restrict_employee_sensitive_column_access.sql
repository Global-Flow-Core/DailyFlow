-- Restrict employee PII at the PostgreSQL privilege layer.
-- Operational fields remain readable under the existing employees RLS policy.
-- Personal contact and departure details are exposed only through a guarded RPC.

revoke select on table public.employees from authenticated;
grant select (
  id,
  organization_id,
  employee_number,
  first_name,
  last_name,
  job_title,
  department,
  employment_type,
  status,
  hired_on,
  created_at,
  user_id
) on table public.employees to authenticated;

create or replace function public.get_employee_sensitive_details(p_organization_id uuid)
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

revoke all on function public.get_employee_sensitive_details(uuid) from public, anon;
grant execute on function public.get_employee_sensitive_details(uuid) to authenticated;

comment on function public.get_employee_sensitive_details(uuid) is
  'Returns employee contact and departure fields only to active-session members with hr.read/hr.manage and access to at least one assigned location.';
