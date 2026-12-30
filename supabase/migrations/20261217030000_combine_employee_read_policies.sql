drop policy if exists employees_select_authorized on public.employees;
drop policy if exists employees_select_self on public.employees;
create policy employees_select_authorized on public.employees
for select to authenticated
using (
  user_id=(select auth.uid())
  or (
    private.has_permission(organization_id,'hr.read')
    and exists (
      select 1 from public.employee_locations el
      where el.organization_id=employees.organization_id
        and el.employee_id=employees.id
        and private.can_access_location(el.location_id)
    )
  )
);
