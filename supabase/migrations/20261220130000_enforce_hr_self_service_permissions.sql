-- Personal HR records must respect the employee's explicit self-service permissions.
drop policy if exists employees_select_authorized on public.employees;
create policy employees_select_authorized on public.employees
for select to authenticated using (
  (
    user_id = (select auth.uid())
    and private.is_active_org_member(organization_id, (select auth.uid()))
    and private.has_permission(organization_id, 'myhr.read')
  )
  or (
    private.has_permission(organization_id, 'hr.read')
    and exists (
      select 1 from public.employee_locations el
      where el.organization_id = employees.organization_id
        and el.employee_id = employees.id
        and private.can_access_location(el.location_id)
    )
  )
);

drop policy if exists employee_attendance_read_authorized on public.employee_attendance;
create policy employee_attendance_read_authorized on public.employee_attendance
for select to authenticated using (
  (
    exists (
      select 1 from public.employees e
      where e.id = employee_attendance.employee_id
        and e.organization_id = employee_attendance.organization_id
        and e.user_id = (select auth.uid())
    )
    and private.is_active_org_member(organization_id, (select auth.uid()))
    and private.has_permission(organization_id, 'myhr.read')
  )
  or (
    private.has_permission(organization_id, 'attendance.read')
    and private.can_access_location(location_id)
  )
);

drop policy if exists employee_leave_read_authorized on public.employee_leave_requests;
create policy employee_leave_read_authorized on public.employee_leave_requests
for select to authenticated using (
  (
    exists (
      select 1 from public.employees e
      where e.id = employee_leave_requests.employee_id
        and e.organization_id = employee_leave_requests.organization_id
        and e.user_id = (select auth.uid())
    )
    and private.is_active_org_member(organization_id, (select auth.uid()))
    and private.has_permission(organization_id, 'myhr.read')
  )
  or (
    private.has_permission(organization_id, 'leaves.read')
    and private.can_access_location(location_id)
  )
);

drop policy if exists employee_reviews_read_authorized on public.employee_reviews;
create policy employee_reviews_read_authorized on public.employee_reviews
for select to authenticated using (
  (
    exists (
      select 1 from public.employees e
      where e.id = employee_reviews.employee_id
        and e.organization_id = employee_reviews.organization_id
        and e.user_id = (select auth.uid())
    )
    and private.is_active_org_member(organization_id, (select auth.uid()))
    and private.has_permission(organization_id, 'myhr.read')
  )
  or (
    private.has_permission(organization_id, 'reviews.read')
    and private.can_access_location(location_id)
  )
);

drop policy if exists employee_contracts_read_authorized on public.employee_contracts;
create policy employee_contracts_read_authorized on public.employee_contracts
for select to authenticated using (
  (
    exists (
      select 1 from public.employees e
      where e.id = employee_contracts.employee_id
        and e.organization_id = employee_contracts.organization_id
        and e.user_id = (select auth.uid())
    )
    and private.is_active_org_member(organization_id, (select auth.uid()))
    and private.has_permission(organization_id, 'contracts.read')
  )
  or (
    private.has_permission(organization_id, 'contracts.hr.read')
    and private.can_access_location(location_id)
  )
);
