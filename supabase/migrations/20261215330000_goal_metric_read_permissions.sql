-- Financial goal rows require both finance and sales permissions; expenses require finance only.
begin;
drop policy if exists goals_select_authorized on public.goals;
create policy goals_select_authorized on public.goals
 for select to authenticated
 using(
  private.has_permission(organization_id,'goals.read')
  and private.can_access_location(location_id)
  and (
   goal_type='manual'
   or (goal_type='sales_count' and private.has_permission(organization_id,'sales.read'))
   or (goal_type='sales_revenue' and private.has_permission(organization_id,'finance.read') and private.has_permission(organization_id,'sales.read'))
   or (goal_type='expense_limit' and private.has_permission(organization_id,'finance.read'))
   or (goal_type='stock_quantity' and private.has_permission(organization_id,'stock.read'))
  )
 );
commit;
