drop policy if exists organization_promotion_locations_read on public.organization_promotion_locations;

create policy organization_promotion_locations_read
on public.organization_promotion_locations
for select
to authenticated
using (
  (
    private.has_permission(organization_id, 'promotions.read')
    or private.has_permission(organization_id, 'promotions.manage')
  )
  and exists (
    select 1
    from public.locations l
    where l.id = organization_promotion_locations.location_id
      and l.organization_id = organization_promotion_locations.organization_id
      and private.can_access_location(l.id)
  )
);
