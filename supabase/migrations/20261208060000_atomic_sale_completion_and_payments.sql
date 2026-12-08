-- Phase 2F: atomic sale creation/completion and payment ledger.
-- This migration is intentionally prepared for review; it must be approved before applying to Supabase.

create table public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  sale_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  payment_method text not null check (
    payment_method in ('cash', 'mobile_money', 'bank_transfer', 'card', 'other')
  ),
  status text not null default 'confirmed' check (
    status in ('pending', 'confirmed', 'failed', 'refunded')
  ),
  reference text check (reference is null or char_length(reference) <= 160),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint sale_payments_sale_same_org_location_fk
    foreign key (organization_id, location_id, sale_id)
    references public.sales (organization_id, location_id, id)
    on delete restrict
);

create index sale_payments_org_location_sale_created_idx
  on public.sale_payments (organization_id, location_id, sale_id, created_at desc);

alter table public.sale_payments enable row level security;

create policy sale_payments_select
  on public.sale_payments
  for select
  to authenticated
  using (
    private.has_permission(organization_id, 'sales.read')
    and private.can_access_location(location_id)
  );

revoke all on table public.sale_payments from anon, authenticated;
grant select on table public.sale_payments to authenticated;

comment on table public.sale_payments is
  'Paiements confirmés associés aux ventes. Les écritures passent exclusivement par les RPC sécurisés.';

-- Sales and lines can no longer be changed directly by browser clients.
-- The RPCs below validate permissions and perform each business operation atomically.
drop policy if exists sales_insert on public.sales;
drop policy if exists sales_update on public.sales;
drop policy if exists sale_items_insert on public.sale_items;
drop policy if exists sale_items_update on public.sale_items;
drop policy if exists sale_items_delete on public.sale_items;

revoke all on table public.sales from anon, authenticated;
revoke all on table public.sale_items from anon, authenticated;
grant select on table public.sales to authenticated;
grant select on table public.sale_items to authenticated;

-- Harden the remaining draft-line policies if they are recreated in a later migration:
-- all references to the outer row must be explicitly qualified.
-- Direct line writes are currently revoked; this comment documents the intended scope.

create or replace function public.create_sale_draft(
  p_organization_id uuid,
  p_location_id uuid,
  p_customer_id uuid default null,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb
)
returns table (
  sale_id uuid,
  sale_number text,
  currency char(3),
  total_minor bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_currency char(3);
  v_product public.products%rowtype;
  v_sale public.sales%rowtype;
  v_input jsonb;
  v_line jsonb;
  v_product_id uuid;
  v_quantity numeric(14,3);
  v_line_total_minor bigint;
  v_subtotal_minor bigint := 0;
  v_lines jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'sales.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_notes is not null and char_length(p_notes) > 500 then
    raise exception 'invalid_notes' using errcode = '22023';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 30 then
    raise exception 'invalid_sale_items' using errcode = '22023';
  end if;

  select o.base_currency
    into v_currency
    from public.organizations o
   where o.id = p_organization_id;

  if not found or v_currency is null or v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_organization_currency' using errcode = '22023';
  end if;

  if not exists (
    select 1
      from public.locations l
     where l.id = p_location_id
       and l.organization_id = p_organization_id
       and l.is_active = true
  ) then
    raise exception 'location_not_available' using errcode = '22023';
  end if;

  if p_customer_id is not null and not exists (
    select 1
      from public.customers c
     where c.id = p_customer_id
       and c.organization_id = p_organization_id
       and c.is_active = true
  ) then
    raise exception 'customer_not_available' using errcode = '22023';
  end if;

  for v_input in
    select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_input) <> 'object' then
      raise exception 'invalid_sale_item' using errcode = '22023';
    end if;

    v_product_id := nullif(v_input ->> 'product_id', '')::uuid;
    v_quantity := (v_input ->> 'quantity')::numeric;

    if v_product_id is null
       or v_quantity is null
       or v_quantity <= 0
       or v_quantity > 999999
       or v_quantity <> round(v_quantity, 3) then
      raise exception 'invalid_sale_item' using errcode = '22023';
    end if;

    select p.*
      into v_product
      from public.products p
     where p.id = v_product_id
       and p.organization_id = p_organization_id
       and p.is_active = true
     for share;

    if not found then
      raise exception 'product_not_available' using errcode = '22023';
    end if;

    v_line_total_minor := round(v_product.price_minor::numeric * v_quantity)::bigint;
    if v_line_total_minor < 0 then
      raise exception 'invalid_sale_item_total' using errcode = '22023';
    end if;

    v_subtotal_minor := v_subtotal_minor + v_line_total_minor;

    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object(
        'product_id', v_product.id,
        'product_name_snapshot', v_product.name,
        'sku_snapshot', v_product.sku,
        'quantity', v_quantity,
        'unit_price_minor', v_product.price_minor,
        'line_total_minor', v_line_total_minor
      )
    );
  end loop;

  insert into public.sales (
    organization_id,
    location_id,
    customer_id,
    status,
    currency,
    subtotal_minor,
    discount_minor,
    tax_minor,
    total_minor,
    paid_minor,
    notes,
    sold_at,
    created_by
  )
  values (
    p_organization_id,
    p_location_id,
    p_customer_id,
    'draft',
    v_currency,
    v_subtotal_minor,
    0,
    0,
    v_subtotal_minor,
    0,
    nullif(trim(p_notes), ''),
    now(),
    v_user_id
  )
  returning * into v_sale;

  for v_line in
    select value from jsonb_array_elements(v_lines)
  loop
    insert into public.sale_items (
      organization_id,
      location_id,
      sale_id,
      product_id,
      product_name_snapshot,
      sku_snapshot,
      quantity,
      unit_price_minor,
      discount_minor,
      tax_minor,
      line_total_minor
    )
    values (
      p_organization_id,
      p_location_id,
      v_sale.id,
      (v_line ->> 'product_id')::uuid,
      v_line ->> 'product_name_snapshot',
      nullif(v_line ->> 'sku_snapshot', ''),
      (v_line ->> 'quantity')::numeric,
      (v_line ->> 'unit_price_minor')::bigint,
      0,
      0,
      (v_line ->> 'line_total_minor')::bigint
    );
  end loop;

  return query
    select v_sale.id, v_sale.sale_number, v_sale.currency, v_sale.total_minor;
end;
$function$;

create or replace function public.complete_sale(
  p_organization_id uuid,
  p_location_id uuid,
  p_sale_id uuid,
  p_payment_amount_minor bigint default 0,
  p_payment_method text default null,
  p_payment_reference text default null
)
returns table (
  sale_id uuid,
  sale_number text,
  status text,
  total_minor bigint,
  paid_minor bigint,
  balance_due_minor bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_sale public.sales%rowtype;
  v_item record;
  v_level public.inventory_levels%rowtype;
  v_total_minor bigint;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'sales.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_payment_amount_minor is null or p_payment_amount_minor < 0 then
    raise exception 'invalid_payment_amount' using errcode = '22023';
  end if;

  if p_payment_reference is not null and char_length(p_payment_reference) > 160 then
    raise exception 'invalid_payment_reference' using errcode = '22023';
  end if;

  if p_payment_amount_minor > 0 then
    if p_payment_method is null
       or p_payment_method not in ('cash', 'mobile_money', 'bank_transfer', 'card', 'other') then
      raise exception 'invalid_payment_method' using errcode = '22023';
    end if;
  elsif p_payment_method is not null then
    raise exception 'invalid_payment_method' using errcode = '22023';
  end if;

  select s.*
    into v_sale
    from public.sales s
   where s.id = p_sale_id
     and s.organization_id = p_organization_id
     and s.location_id = p_location_id
   for update;

  if not found then
    raise exception 'sale_not_found' using errcode = 'P0002';
  end if;

  if v_sale.status <> 'draft' then
    raise exception 'sale_not_draft' using errcode = '22023';
  end if;

  select coalesce(sum(si.line_total_minor), 0)::bigint
    into v_total_minor
    from public.sale_items si
   where si.sale_id = p_sale_id
     and si.organization_id = p_organization_id
     and si.location_id = p_location_id;

  if not exists (
    select 1
      from public.sale_items si
     where si.sale_id = p_sale_id
       and si.organization_id = p_organization_id
       and si.location_id = p_location_id
  ) then
    raise exception 'empty_sale' using errcode = '22023';
  end if;

  if p_payment_amount_minor > v_total_minor then
    raise exception 'payment_exceeds_total' using errcode = '22023';
  end if;

  for v_item in
    select si.product_id, si.quantity, p.track_inventory, p.is_active
      from public.sale_items si
      left join public.products p
        on p.id = si.product_id
       and p.organization_id = si.organization_id
     where si.sale_id = p_sale_id
       and si.organization_id = p_organization_id
       and si.location_id = p_location_id
  loop
    if v_item.product_id is not null then
      if not coalesce(v_item.is_active, false) then
        raise exception 'product_not_available' using errcode = '22023';
      end if;

      if coalesce(v_item.track_inventory, false) then
        select il.*
          into v_level
          from public.inventory_levels il
         where il.organization_id = p_organization_id
           and il.location_id = p_location_id
           and il.product_id = v_item.product_id
         for update;

        if not found
           or v_level.quantity_on_hand - v_level.quantity_reserved < v_item.quantity then
          raise exception 'insufficient_stock' using errcode = 'P0001';
        end if;

        update public.inventory_levels
           set quantity_on_hand = quantity_on_hand - v_item.quantity,
               updated_at = now()
         where organization_id = p_organization_id
           and location_id = p_location_id
           and product_id = v_item.product_id;

        insert into public.inventory_movements (
          organization_id,
          location_id,
          product_id,
          movement_type,
          quantity_delta,
          note,
          reference_type,
          reference_id,
          created_by
        )
        values (
          p_organization_id,
          p_location_id,
          v_item.product_id,
          'sale',
          -v_item.quantity,
          'Vente ' || v_sale.sale_number,
          'sale',
          v_sale.id,
          v_user_id
        );
      end if;
    end if;
  end loop;

  if p_payment_amount_minor > 0 then
    insert into public.sale_payments (
      organization_id,
      location_id,
      sale_id,
      amount_minor,
      currency,
      payment_method,
      status,
      reference,
      created_by
    )
    values (
      p_organization_id,
      p_location_id,
      v_sale.id,
      p_payment_amount_minor,
      v_sale.currency,
      p_payment_method,
      'confirmed',
      nullif(trim(p_payment_reference), ''),
      v_user_id
    );
  end if;

  update public.sales
     set status = 'completed',
         subtotal_minor = v_total_minor,
         discount_minor = 0,
         tax_minor = 0,
         total_minor = v_total_minor,
         paid_minor = p_payment_amount_minor,
         sold_at = coalesce(sold_at, now()),
         updated_at = now()
   where id = v_sale.id
     and organization_id = p_organization_id
     and location_id = p_location_id;

  return query
    select v_sale.id,
           v_sale.sale_number,
           'completed'::text,
           v_total_minor,
           p_payment_amount_minor,
           v_total_minor - p_payment_amount_minor;
end;
$function$;

create or replace function public.record_sale_payment(
  p_organization_id uuid,
  p_location_id uuid,
  p_sale_id uuid,
  p_amount_minor bigint,
  p_payment_method text,
  p_payment_reference text default null
)
returns table (
  sale_id uuid,
  paid_minor bigint,
  balance_due_minor bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_sale public.sales%rowtype;
  v_new_paid_minor bigint;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'sales.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'invalid_payment_amount' using errcode = '22023';
  end if;

  if p_payment_method is null
     or p_payment_method not in ('cash', 'mobile_money', 'bank_transfer', 'card', 'other') then
    raise exception 'invalid_payment_method' using errcode = '22023';
  end if;

  if p_payment_reference is not null and char_length(p_payment_reference) > 160 then
    raise exception 'invalid_payment_reference' using errcode = '22023';
  end if;

  select s.*
    into v_sale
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

  v_new_paid_minor := v_sale.paid_minor + p_amount_minor;
  if v_new_paid_minor > v_sale.total_minor then
    raise exception 'payment_exceeds_balance' using errcode = '22023';
  end if;

  insert into public.sale_payments (
    organization_id,
    location_id,
    sale_id,
    amount_minor,
    currency,
    payment_method,
    status,
    reference,
    created_by
  )
  values (
    p_organization_id,
    p_location_id,
    v_sale.id,
    p_amount_minor,
    v_sale.currency,
    p_payment_method,
    'confirmed',
    nullif(trim(p_payment_reference), ''),
    v_user_id
  );

  update public.sales
     set paid_minor = v_new_paid_minor,
         updated_at = now()
   where id = v_sale.id
     and organization_id = p_organization_id
     and location_id = p_location_id;

  return query
    select v_sale.id, v_new_paid_minor, v_sale.total_minor - v_new_paid_minor;
end;
$function$;

revoke all on function public.create_sale_draft(uuid, uuid, uuid, text, jsonb) from public, anon;
revoke all on function public.complete_sale(uuid, uuid, uuid, bigint, text, text) from public, anon;
revoke all on function public.record_sale_payment(uuid, uuid, uuid, bigint, text, text) from public, anon;

grant execute on function public.create_sale_draft(uuid, uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.complete_sale(uuid, uuid, uuid, bigint, text, text) to authenticated;
grant execute on function public.record_sale_payment(uuid, uuid, uuid, bigint, text, text) to authenticated;

comment on function public.create_sale_draft(uuid, uuid, uuid, text, jsonb) is
  'Crée une vente brouillon et toutes ses lignes atomiquement, avec prix du catalogue vérifiés côté base.';

comment on function public.complete_sale(uuid, uuid, uuid, bigint, text, text) is
  'Valide une vente brouillon, vérifie et décrémente le stock, enregistre le paiement initial et clôture la vente dans une seule transaction.';

comment on function public.record_sale_payment(uuid, uuid, uuid, bigint, text, text) is
  'Enregistre un paiement complémentaire confirmé sur une vente terminée et met à jour le solde payé atomiquement.';
