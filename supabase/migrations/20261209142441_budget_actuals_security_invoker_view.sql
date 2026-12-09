-- Security-invoker view: actual budget spending is derived from expenses.
-- RLS on both underlying tables remains in force for the requesting user.
create or replace view public.budget_actuals
with (security_invoker = true)
as
select
  b.id as budget_id,
  b.organization_id,
  b.location_id,
  b.category,
  b.amount_minor as budget_amount_minor,
  b.currency,
  b.period_start,
  b.period_end,
  b.notes,
  b.status,
  coalesce(sum(e.amount_minor),0)::bigint as actual_amount_minor,
  count(e.id)::bigint as expense_count
from public.budgets b
left join public.expenses e
  on e.organization_id=b.organization_id
 and e.location_id=b.location_id
 and lower(e.category)=lower(b.category)
 and e.expense_date between b.period_start and b.period_end
group by b.id;

revoke all on public.budget_actuals from public,anon;
grant select on public.budget_actuals to authenticated;

comment on view public.budget_actuals is
  'Budget target and actual expenses. SECURITY INVOKER keeps organization and location RLS from both source tables.';
