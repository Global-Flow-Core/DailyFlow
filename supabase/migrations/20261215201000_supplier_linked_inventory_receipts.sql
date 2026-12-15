-- Link stock purchase receipts to their suppliers without exposing purchase costs.
create unique index if not exists suppliers_organization_id_id_uidx
  on public.suppliers (organization_id, id);

alter table public.inventory_movements
  add column if not exists supplier_id uuid;

alter table public.inventory_movements
  add constraint inventory_movements_supplier_same_org_fk
  foreign key (organization_id, supplier_id)
  references public.suppliers (organization_id, id);

create index if not exists inventory_movements_supplier_idx
  on public.inventory_movements (organization_id, supplier_id, created_at desc)
  where supplier_id is not null;

create or replace function public.record_supplier_inventory_purchase(
  p_organization_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_supplier_id uuid,
  p_quantity numeric,
  p_note text default null
)
returns table(movement_id uuid, quantity_on_hand numeric)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_quantity numeric(14,3);
  v_quantity_on_hand numeric(14,3);
  v_movement_id uuid;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if p_quantity is null or p_quantity <= 0 or p_quantity > 99999999
     or p_quantity <> round(p_quantity, 3)
     or (p_note is not null and length(p_note) > 500) then
    raise exception 'invalid_purchase_quantity' using errcode = '22023';
  end if;

  if not private.has_permission(p_organization_id, 'stock.manage')
     or not private.has_permission(p_organization_id, 'suppliers.read')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.suppliers s
    where s.id = p_supplier_id
      and s.organization_id = p_organization_id
      and s.is_active = true
  ) then
    raise exception 'supplier_not_available' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.products p
    where p.id = p_product_id
      and p.organization_id = p_organization_id
      and p.is_active = true
      and p.track_inventory = true
  ) then
    raise exception 'inventory_product_not_found' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.locations l
    where l.id = p_location_id
      and l.organization_id = p_organization_id
      and l.is_active = true
  ) then
    raise exception 'inventory_location_not_found' using errcode = '22023';
  end if;

  insert into public.inventory_levels (
    organization_id, location_id, product_id, quantity_on_hand, quantity_reserved
  )
  values (p_organization_id, p_location_id, p_product_id, p_quantity, 0)
  on conflict (organization_id, location_id, product_id)
  do update set
    quantity_on_hand = public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand,
    updated_at = now()
  returning public.inventory_levels.quantity_on_hand into v_quantity_on_hand;

  insert into public.inventory_movements (
    organization_id, location_id, product_id, movement_type,
    quantity_delta, note, reference_type, reference_id, supplier_id, created_by
  )
  values (
    p_organization_id, p_location_id, p_product_id, 'purchase',
    p_quantity, nullif(trim(coalesce(p_note, '')), ''),
    'supplier', p_supplier_id, p_supplier_id, v_user_id
  )
  returning id into v_movement_id;

  return query select v_movement_id, v_quantity_on_hand;
end;
$function$;

revoke all on function public.record_supplier_inventory_purchase(uuid,uuid,uuid,uuid,numeric,text) from public, anon;
grant execute on function public.record_supplier_inventory_purchase(uuid,uuid,uuid,uuid,numeric,text) to authenticated;
