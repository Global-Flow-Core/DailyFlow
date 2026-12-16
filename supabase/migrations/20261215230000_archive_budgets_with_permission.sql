-- DailyFlow Phase 3: controlled budget archiving.
-- Archived budgets remain visible for historical reporting and cannot be edited or reused as active targets.
create or replace function public.archive_budget(
  p_organization_id uuid,
  p_location_id uuid,
  p_budget_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select b.status into v_status
  from public.budgets b
  where b.id = p_budget_id
    and b.organization_id = p_organization_id
    and b.location_id = p_location_id
  for update;

  if not found or v_status <> 'active' then
    raise exception 'budget_not_active' using errcode = '22023';
  end if;

  update public.budgets
  set status = 'archived', updated_at = now()
  where id = p_budget_id
    and organization_id = p_organization_id
    and location_id = p_location_id
    and status = 'active';
end;
$function$;

revoke all on function public.archive_budget(uuid,uuid,uuid) from public, anon;
grant execute on function public.archive_budget(uuid,uuid,uuid) to authenticated, service_role;

comment on function public.archive_budget(uuid,uuid,uuid) is
  'Archives an active budget after finance.manage and establishment access checks; preserves its history and actuals.';
