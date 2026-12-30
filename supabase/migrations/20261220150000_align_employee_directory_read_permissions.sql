-- Keep the employee directory's RLS aligned with its dedicated employees.read permission.
drop policy if exists employees_select_authorized on public.employees;
create policy employees_select_authorized on public.employees
for select to authenticated using (
  (
    user_id = (select auth.uid())
    and private.is_active_org_member(organization_id, (select auth.uid()))
    and private.has_permission(organization_id, 'myhr.read')
  )
  or (
    (
      private.has_permission(organization_id, 'employees.read')
      or private.has_permission(organization_id, 'hr.read')
    )
    and exists (
      select 1 from public.employee_locations el
      where el.organization_id = employees.organization_id
        and el.employee_id = employees.id
        and private.can_access_location(el.location_id)
    )
  )
);

drop policy if exists employee_locations_select_authorized on public.employee_locations;
create policy employee_locations_select_authorized on public.employee_locations
for select to authenticated using (
  (
    private.has_permission(organization_id, 'employees.read')
    or private.has_permission(organization_id, 'hr.read')
  )
  and private.can_access_location(location_id)
);
