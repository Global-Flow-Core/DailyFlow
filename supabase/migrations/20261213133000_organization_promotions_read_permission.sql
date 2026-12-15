-- Allow designated business roles to view promotion definitions without managing them.
insert into public.permissions (code, name, description)
values (
  'promotions.read',
  'Consulter les promotions',
  'Consulter les promotions commerciales de l’entreprise'
)
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code in ('owner', 'admin', 'manager', 'viewer')
  and p.code = 'promotions.read'
on conflict do nothing;

drop policy if exists organization_promotions_read on public.organization_promotions;
create policy organization_promotions_read
  on public.organization_promotions
  for select to authenticated
  using (
    private.has_permission(organization_id, 'promotions.manage')
    or private.has_permission(organization_id, 'promotions.read')
  );

create policy organization_promotion_locations_read
  on public.organization_promotion_locations
  for select to authenticated
  using (
    private.has_permission(organization_id, 'promotions.manage')
    or private.has_permission(organization_id, 'promotions.read')
  );
