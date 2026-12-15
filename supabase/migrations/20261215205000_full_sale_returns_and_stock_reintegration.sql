-- Full sale return with stock reintegration and auditable refund record.
create table public.sale_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  location_id uuid not null,
  sale_id uuid not null,
  return_number text not null default ('RET-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 12))),
  returned_total_minor bigint not null check (returned_total_minor >= 0),
  refund_amount_minor bigint not null check (refund_amount_minor >= 0),
  refund_method text not null check (refund_method in ('cash','mobile_money','bank_transfer','card','other')),
  refund_reference text check (refund_reference is null or char_length(refund_reference) <= 160),
  notes text check (notes is null or char_length(notes) <= 500),
  processed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint sale_returns_sale_same_org_location_fk
    foreign key (organization_id, location_id, sale_id)
    references public.sales (organization_id, location_id, id) on delete restrict,
  constraint sale_returns_org_location_id_key unique (organization_id, location_id, id),
  constraint sale_returns_one_per_sale unique (organization_id, location_id, sale_id)
);

create table public.sale_return_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  location_id uuid not null,
  return_id uuid not null,
  sale_item_id uuid not null references public.sale_items(id) on delete restrict,
  product_id uuid,
  product_name_snapshot text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  created_at timestamptz not null default now(),
  constraint sale_return_items_return_same_org_location_fk
    foreign key (organization_id, location_id, return_id)
    references public.sale_returns (organization_id, location_id, id) on delete restrict,
  constraint sale_return_items_product_same_org_fk
    foreign key (organization_id, product_id)
    references public.products (organization_id, id) on delete restrict
);

create index sale_returns_org_location_created_idx
  on public.sale_returns (organization_id, location_id, created_at desc);
create index sale_return_items_org_return_idx
  on public.sale_return_items (organization_id, return_id);

alter table public.sale_returns enable row level security;
alter table public.sale_return_items enable row level security;

create policy sale_returns_select
  on public.sale_returns for select to authenticated
  using (
    private.has_permission(organization_id, 'sales.read')
    and private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

create policy sale_return_items_select
  on public.sale_return_items for select to authenticated
  using (
    private.has_permission(organization_id, 'sales.read')
    and private.has_permission(organization_id, 'finances.read')
    and private.can_access_location(location_id)
  );

revoke all on public.sale_returns, public.sale_return_items from authenticated, anon, public;
grant select on public.sale_returns, public.sale_return_items to authenticated;

create or replace function public.refund_completed_sale(
  p_organization_id uuid,
  p_location_id uuid,
  p_sale_id uuid,
  p_refund_method text,
  p_refund_reference text default null,
  p_notes text default null
)
returns table(return_id uuid, return_number text, refund_amount_minor bigint)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_sale public.sales%rowtype;
  v_return_id uuid;
  v_return_number text;
  v_item record;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'sales.update')
     or not private.has_permission(p_organization_id, 'finances.read')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_refund_method is null
     or p_refund_method not in ('cash','mobile_money','bank_transfer','card','other')
     or (p_refund_reference is not null and char_length(p_refund_reference) > 160)
     or (p_notes is not null and char_length(p_notes) > 500) then
    raise exception 'invalid_refund_details' using errcode = '22023';
  end if;

  select s.* into v_sale
  from public.sales s
  where s.id = p_sale_id
    and s.organization_id = p_organization_id
    and s.location_id = p_location_id
  for update;

  if not found then
    raise exception 'sale_not_found' using errcode = 'P0002';
  end if;

  if v_sale.status <> 'completed' then
    raise exception 'sale_not_completed' using errcode = '22023';
  end if;

  if v_sale.paid_minor <= 0 then
    raise exception 'sale_has_no_confirmed_payment' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.sale_returns sr
    where sr.organization_id = p_organization_id
      and sr.location_id = p_location_id
      and sr.sale_id = p_sale_id
  ) then
    raise exception 'sale_already_refunded' using errcode = '22023';
  end if;

  insert into public.sale_returns (
    organization_id, location_id, sale_id,
    returned_total_minor, refund_amount_minor,
    refund_method, refund_reference, notes, processed_by
  )
  values (
    p_organization_id, p_location_id, p_sale_id,
    v_sale.total_minor, v_sale.paid_minor,
    p_refund_method, nullif(trim(coalesce(p_refund_reference, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''), v_user_id
  )
  returning id, return_number into v_return_id, v_return_number;

  insert into public.sale_return_items (
    organization_id, location_id, return_id, sale_item_id,
    product_id, product_name_snapshot, quantity,
    unit_price_minor, line_total_minor
  )
  select
    p_organization_id, p_location_id, v_return_id, si.id,
    si.product_id, si.product_name_snapshot, si.quantity,
    si.unit_price_minor, si.line_total_minor
  from public.sale_items si
  where si.organization_id = p_organization_id
    and si.location_id = p_location_id
    and si.sale_id = p_sale_id;

  for v_item in
    select si.product_id, sum(si.quantity)::numeric(14,3) as quantity
    from public.sale_items si
    join public.products p
      on p.id = si.product_id
     and p.organization_id = si.organization_id
    where si.organization_id = p_organization_id
      and si.location_id = p_location_id
      and si.sale_id = p_sale_id
      and p.track_inventory = true
    group by si.product_id
  loop
    insert into public.inventory_levels (
      organization_id, location_id, product_id, quantity_on_hand, quantity_reserved
    )
    values (
      p_organization_id, p_location_id, v_item.product_id, v_item.quantity, 0
    )
    on conflict (organization_id, location_id, product_id)
    do update set
      quantity_on_hand = public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand,
      updated_at = now();

    insert into public.inventory_movements (
      organization_id, location_id, product_id, movement_type,
      quantity_delta, note, reference_type, reference_id, created_by
    )
    values (
      p_organization_id, p_location_id, v_item.product_id, 'return',
      v_item.quantity, 'Retour intégral ' || v_sale.sale_number,
      'sale_return', v_return_id, v_user_id
    );
  end loop;

  update public.sale_payments
  set status = 'refunded'
  where organization_id = p_organization_id
    and location_id = p_location_id
    and sale_id = p_sale_id
    and status = 'confirmed';

  update public.sales
  set status = 'refunded', updated_at = now()
  where id = p_sale_id
    and organization_id = p_organization_id
    and location_id = p_location_id;

  return query select v_return_id, v_return_number, v_sale.paid_minor;
end;
$function$;

revoke all on function public.refund_completed_sale(uuid,uuid,uuid,text,text,text) from public, anon;
grant execute on function public.refund_completed_sale(uuid,uuid,uuid,text,text,text) to authenticated;
