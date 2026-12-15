-- Consolidate the included-location and paid-add-on rules into one INSERT policy.
-- This preserves existing add-on behavior while avoiding multiple permissive policies.

drop policy if exists "managers can create included locations within plan limit" on public.locations;
drop policy if exists "managers can create subscribed additional locations" on public.locations;

create policy "managers can create locations within plan or active add-on"
  on public.locations
  for insert
  to authenticated
  with check (
    private.can_manage_org(organization_id)
    and is_primary = false
    and (
      (
        subscription_id is null
        and private.can_add_org_location(organization_id)
      )
      or
      (
        subscription_id is not null
        and exists (
          select 1
          from public.location_addon_subscriptions s
          where s.id = locations.subscription_id
            and s.organization_id = locations.organization_id
            and s.status = 'active'
            and s.current_period_end > now()
        )
      )
    )
  );
