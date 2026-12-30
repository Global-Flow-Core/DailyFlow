-- Physical stock count: reconcile legacy fractional balances without rewriting the historical movement ledger.
create table public.inventory_stocktakes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  product_id uuid not null,
  previous_quantity numeric(14,3) not null,
  counted_quantity bigint not null check (counted_quantity >= 0),
  difference numeric(14,3) not null,
  note text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint inventory_stocktakes_location_same_org_fk
    foreign key (organization_id, location_id)
    references public.locations(organization_id, id) on delete restrict,
  constraint inventory_stocktakes_product_same_org_fk
    foreign key (organization_id, product_id)
    references public.products(organization_id, id) on delete restrict,
  check (note is null or length(note) <= 500)
);

create index inventory_stocktakes_org_location_created_idx
  on public.inventory_stocktakes(organization_id, location_id, created_at desc);
create index inventory_stocktakes_org_product_created_idx
  on public.inventory_stocktakes(organization_id, product_id, created_at desc);

alter table public.inventory_stocktakes enable row level security;
create policy inventory_stocktakes_read_authorized
  on public.inventory_stocktakes for select to authenticated
  using (
    private.has_permission(organization_id, 'stock.read')
    and private.can_access_location(location_id)
  );

revoke all on public.inventory_stocktakes from anon, authenticated, public;
grant select on public.inventory_stocktakes to authenticated;

create or replace function private.reconcile_inventory_stock_internal(
  p_organization_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_counted_quantity bigint,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_previous numeric(14,3) := 0;
  v_reserved numeric(14,3) := 0;
  v_stocktake_id uuid;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id, 'stock.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_counted_quantity is null or p_counted_quantity < 0 or p_counted_quantity > 99999999
     or (p_note is not null and length(p_note) > 500) then
    raise exception 'invalid_stock_count' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.locations l
    where l.id = p_location_id
      and l.organization_id = p_organization_id
      and l.is_active = true
      and private.can_access_location(l.id)
  ) then
    raise exception 'location_not_accessible' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.products p
    where p.id = p_product_id
      and p.organization_id = p_organization_id
      and p.track_inventory = true
  ) then
    raise exception 'product_not_available' using errcode = '22023';
  end if;

  select il.quantity_on_hand, il.quantity_reserved
    into v_previous, v_reserved
  from public.inventory_levels il
  where il.organization_id = p_organization_id
    and il.location_id = p_location_id
    and il.product_id = p_product_id
  for update;

  if not found then
    v_previous := 0;
    v_reserved := 0;
  end if;

  if p_counted_quantity < v_reserved then
    raise exception 'count_below_reserved_stock' using errcode = '22023';
  end if;

  insert into public.inventory_stocktakes (
    organization_id, location_id, product_id,
    previous_quantity, counted_quantity, difference, note, created_by
  ) values (
    p_organization_id, p_location_id, p_product_id,
    v_previous, p_counted_quantity, p_counted_quantity - v_previous,
    nullif(trim(coalesce(p_note, '')), ''), v_user_id
  ) returning id into v_stocktake_id;

  insert into public.inventory_levels (
    organization_id, location_id, product_id, quantity_on_hand, quantity_reserved
  ) values (
    p_organization_id, p_location_id, p_product_id, p_counted_quantity, v_reserved
  )
  on conflict (organization_id, location_id, product_id)
  do update set quantity_on_hand = excluded.quantity_on_hand;

  return v_stocktake_id;
end;
$function$;

revoke all on function private.reconcile_inventory_stock_internal(uuid, uuid, uuid, bigint, text)
  from public, anon;
grant execute on function private.reconcile_inventory_stock_internal(uuid, uuid, uuid, bigint, text)
  to authenticated, service_role;

create or replace function public.reconcile_inventory_stock(
  p_organization_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_counted_quantity bigint,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.reconcile_inventory_stock_internal(
    p_organization_id, p_location_id, p_product_id, p_counted_quantity, p_note
  );
$function$;

revoke all on function public.reconcile_inventory_stock(uuid, uuid, uuid, bigint, text)
  from public, anon;
grant execute on function public.reconcile_inventory_stock(uuid, uuid, uuid, bigint, text)
  to authenticated;

comment on table public.inventory_stocktakes is
  'Historique des inventaires physiques et corrections de quantités de stock.';
comment on function public.reconcile_inventory_stock(uuid, uuid, uuid, bigint, text) is
  'Enregistre un comptage physique entier et remplace le stock théorique après vérification des droits et des réservations.';
