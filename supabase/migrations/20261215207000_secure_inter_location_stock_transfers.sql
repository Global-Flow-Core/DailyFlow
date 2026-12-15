-- Atomic stock transfers between locations within the same organization.
create table public.inventory_transfers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  source_location_id uuid not null,
  destination_location_id uuid not null,
  product_id uuid not null,
  quantity numeric(14,3) not null check (quantity > 0),
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint inventory_transfers_org_id_id_key unique (organization_id, id),
  constraint inventory_transfers_distinct_locations check (source_location_id <> destination_location_id),
  constraint inventory_transfers_source_same_org_fk
    foreign key (organization_id, source_location_id)
    references public.locations (organization_id, id) on delete restrict,
  constraint inventory_transfers_destination_same_org_fk
    foreign key (organization_id, destination_location_id)
    references public.locations (organization_id, id) on delete restrict,
  constraint inventory_transfers_product_same_org_fk
    foreign key (organization_id, product_id)
    references public.products (organization_id, id) on delete restrict
);

create index inventory_transfers_org_source_created_idx
  on public.inventory_transfers (organization_id, source_location_id, created_at desc);
create index inventory_transfers_org_destination_created_idx
  on public.inventory_transfers (organization_id, destination_location_id, created_at desc);

alter table public.inventory_transfers enable row level security;
create policy inventory_transfers_select
  on public.inventory_transfers for select to authenticated
  using (
    private.has_permission(organization_id, 'stock.read')
    and (
      private.can_access_location(source_location_id)
      or private.can_access_location(destination_location_id)
    )
  );

revoke all on public.inventory_transfers from authenticated, anon, public;
grant select on public.inventory_transfers to authenticated;

create or replace function public.transfer_inventory_between_locations(
  p_organization_id uuid,
  p_source_location_id uuid,
  p_destination_location_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_note text default null
)
returns table(transfer_id uuid, source_quantity_on_hand numeric, destination_quantity_on_hand numeric)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_source_level public.inventory_levels%rowtype;
  v_source_quantity numeric(14,3);
  v_destination_quantity numeric(14,3);
  v_transfer_id uuid;
  v_transfer_note text;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'stock.manage')
     or not private.can_access_location(p_source_location_id)
     or not private.can_access_location(p_destination_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_source_location_id = p_destination_location_id
     or p_quantity is null or p_quantity <= 0 or p_quantity > 99999999
     or p_quantity <> round(p_quantity, 3)
     or (p_note is not null and char_length(p_note) > 500) then
    raise exception 'invalid_transfer' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.locations l
    where l.id = p_source_location_id and l.organization_id = p_organization_id and l.is_active = true
  ) or not exists (
    select 1 from public.locations l
    where l.id = p_destination_location_id and l.organization_id = p_organization_id and l.is_active = true
  ) then
    raise exception 'transfer_location_not_available' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.products p
    where p.id = p_product_id and p.organization_id = p_organization_id
      and p.is_active = true and p.track_inventory = true
  ) then
    raise exception 'inventory_product_not_found' using errcode = '22023';
  end if;

  select il.* into v_source_level
  from public.inventory_levels il
  where il.organization_id = p_organization_id
    and il.location_id = p_source_location_id
    and il.product_id = p_product_id
  for update;

  if not found or v_source_level.quantity_on_hand - v_source_level.quantity_reserved < p_quantity then
    raise exception 'insufficient_stock' using errcode = 'P0001';
  end if;

  update public.inventory_levels
  set quantity_on_hand = quantity_on_hand - p_quantity, updated_at = now()
  where organization_id = p_organization_id
    and location_id = p_source_location_id
    and product_id = p_product_id
  returning quantity_on_hand into v_source_quantity;

  insert into public.inventory_levels (
    organization_id, location_id, product_id, quantity_on_hand, quantity_reserved
  )
  values (p_organization_id, p_destination_location_id, p_product_id, p_quantity, 0)
  on conflict (organization_id, location_id, product_id)
  do update set
    quantity_on_hand = public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand,
    updated_at = now()
  returning quantity_on_hand into v_destination_quantity;

  insert into public.inventory_transfers (
    organization_id, source_location_id, destination_location_id,
    product_id, quantity, note, created_by
  )
  values (
    p_organization_id, p_source_location_id, p_destination_location_id,
    p_product_id, p_quantity, nullif(trim(coalesce(p_note, '')), ''), v_user_id
  )
  returning id into v_transfer_id;

  v_transfer_note := 'Transfert ' || v_transfer_id::text;

  insert into public.inventory_movements (
    organization_id, location_id, product_id, movement_type,
    quantity_delta, note, reference_type, reference_id, created_by
  )
  values (
    p_organization_id, p_source_location_id, p_product_id, 'transfer_out',
    -p_quantity, v_transfer_note || ' · vers ' || p_destination_location_id::text,
    'transfer', v_transfer_id, v_user_id
  );

  insert into public.inventory_movements (
    organization_id, location_id, product_id, movement_type,
    quantity_delta, note, reference_type, reference_id, created_by
  )
  values (
    p_organization_id, p_destination_location_id, p_product_id, 'transfer_in',
    p_quantity, v_transfer_note || ' · depuis ' || p_source_location_id::text,
    'transfer', v_transfer_id, v_user_id
  );

  return query select v_transfer_id, v_source_quantity, v_destination_quantity;
end;
$function$;

revoke all on function public.transfer_inventory_between_locations(uuid,uuid,uuid,uuid,numeric,text) from public, anon;
grant execute on function public.transfer_inventory_between_locations(uuid,uuid,uuid,uuid,numeric,text) to authenticated;
