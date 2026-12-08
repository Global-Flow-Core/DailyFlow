alter table public.sale_items drop constraint if exists sale_items_product_same_org_fk;
alter table public.sale_items
  add constraint sale_items_product_same_org_fk
  foreign key (organization_id, product_id)
  references public.products(organization_id, id)
  on delete restrict;

drop policy if exists sale_items_update on public.sale_items;
create policy sale_items_update on public.sale_items
for update to authenticated
using (
  private.has_permission(organization_id, 'sales.manage')
  and private.can_access_location(location_id)
  and exists (select 1 from public.sales s where s.id = sale_id
    and s.organization_id = organization_id and s.location_id = location_id and s.status = 'draft')
)
with check (
  private.has_permission(organization_id, 'sales.manage')
  and private.can_access_location(location_id)
  and exists (select 1 from public.sales s where s.id = sale_id
    and s.organization_id = organization_id and s.location_id = location_id and s.status = 'draft')
);
