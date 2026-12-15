-- Consolidate location creation under the included-establishment plan limit.
-- Separate per-location add-on subscriptions are not part of the approved DailyFlow pricing model.

drop policy if exists "managers can create included locations within plan limit" on public.locations;
drop policy if exists "managers can create subscribed additional locations" on public.locations;

drop policy if exists "managers can create locations within plan or active add-on" on public.locations;
create policy "managers can create locations within plan limit"
  on public.locations
  for insert
  to authenticated
  with check (
    private.can_manage_org(organization_id)
    and is_primary = false
    and private.can_add_org_location(organization_id)
  );
