-- Contract self-service access must follow the employee's current account link.
-- Do not rely on employee_user_id: it is a historical snapshot and can become stale
-- after an employee is unlinked or linked to a different account.
drop policy if exists employee_contracts_read_authorized on public.employee_contracts;

create policy employee_contracts_read_authorized on public.employee_contracts
for select to authenticated using (
  exists (
    select 1
    from public.employees e
    where e.id = employee_contracts.employee_id
      and e.organization_id = employee_contracts.organization_id
      and e.user_id = (select auth.uid())
  )
  or (
    private.has_permission(organization_id,'contracts.hr.read')
    and private.can_access_location(location_id)
  )
);

comment on policy employee_contracts_read_authorized on public.employee_contracts is
  'Employees can read their contracts only while their current employee record is linked to their account; HR access remains permission- and location-scoped.';
