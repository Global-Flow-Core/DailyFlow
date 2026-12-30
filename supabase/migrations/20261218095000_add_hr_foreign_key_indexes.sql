-- Add covering indexes for the remaining unindexed Phase 4 HR foreign keys.
create index if not exists employee_locations_employee_org_fk_idx
  on public.employee_locations (employee_id, organization_id);
create index if not exists employee_locations_location_org_fk_idx
  on public.employee_locations (location_id, organization_id);
create index if not exists employees_created_by_fk_idx
  on public.employees (created_by);
create index if not exists employees_departed_by_fk_idx
  on public.employees (departed_by);
create index if not exists employees_user_id_fk_idx
  on public.employees (user_id);
