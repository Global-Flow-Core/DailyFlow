-- Keep the same access rules while avoiding overlapping SELECT policies.
drop policy if exists organization_promotion_locations_manage on public.organization_promotion_locations;
drop policy if exists organization_promotion_locations_read on public.organization_promotion_locations;

create policy organization_promotion_locations_read
  on public.organization_promotion_locations
  for select to authenticated
  using (
    private.has_permission(organization_id, 'promotions.read')
    or private.has_permission(organization_id, 'promotions.manage')
  );

create policy organization_promotion_locations_insert
  on public.organization_promotion_locations
  for insert to authenticated
  with check (private.has_permission(organization_id, 'promotions.manage'));

create policy organization_promotion_locations_update
  on public.organization_promotion_locations
  for update to authenticated
  using (private.has_permission(organization_id, 'promotions.manage'))
  with check (private.has_permission(organization_id, 'promotions.manage'));

create policy organization_promotion_locations_delete
  on public.organization_promotion_locations
  for delete to authenticated
  using (private.has_permission(organization_id, 'promotions.manage'));
