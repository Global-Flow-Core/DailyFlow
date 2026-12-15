-- Apply the same domain permissions to audit and assignment metadata as to goal rows.
begin;

drop policy if exists goal_audit_events_read_authorized on public.goal_audit_events;
create policy goal_audit_events_read_authorized on public.goal_audit_events
 for select to authenticated
 using(
  private.has_permission(organization_id,'goals.read')
  and private.can_access_location(location_id)
  and (
   coalesce(new_values->>'goal_type',old_values->>'goal_type')='manual'
   or (coalesce(new_values->>'goal_type',old_values->>'goal_type')='sales_count' and private.has_permission(organization_id,'sales.read'))
   or (coalesce(new_values->>'goal_type',old_values->>'goal_type')='sales_revenue' and private.has_permission(organization_id,'finance.read') and private.has_permission(organization_id,'sales.read'))
   or (coalesce(new_values->>'goal_type',old_values->>'goal_type')='expense_limit' and private.has_permission(organization_id,'finance.read'))
   or (coalesce(new_values->>'goal_type',old_values->>'goal_type')='stock_quantity' and private.has_permission(organization_id,'stock.read'))
  )
 );

drop policy if exists goal_assignments_read_authorized on public.goal_assignments;
create policy goal_assignments_read_authorized on public.goal_assignments
 for select to authenticated
 using(
  private.has_permission(organization_id,'goals.read')
  and private.can_access_location(location_id)
  and exists(
   select 1 from public.goals g where g.id=goal_assignments.goal_id and g.organization_id=goal_assignments.organization_id
    and (
     g.goal_type='manual'
     or (g.goal_type='sales_count' and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='sales_revenue' and private.has_permission(g.organization_id,'finance.read') and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='expense_limit' and private.has_permission(g.organization_id,'finance.read'))
     or (g.goal_type='stock_quantity' and private.has_permission(g.organization_id,'stock.read'))
    )
  )
 );

drop policy if exists goal_team_assignments_read_authorized on public.goal_team_assignments;
create policy goal_team_assignments_read_authorized on public.goal_team_assignments
 for select to authenticated
 using(
  private.has_permission(organization_id,'goals.read')
  and private.can_access_location(location_id)
  and exists(
   select 1 from public.goals g where g.id=goal_team_assignments.goal_id and g.organization_id=goal_team_assignments.organization_id
    and (
     g.goal_type='manual'
     or (g.goal_type='sales_count' and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='sales_revenue' and private.has_permission(g.organization_id,'finance.read') and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='expense_limit' and private.has_permission(g.organization_id,'finance.read'))
     or (g.goal_type='stock_quantity' and private.has_permission(g.organization_id,'stock.read'))
    )
  )
 );

commit;
