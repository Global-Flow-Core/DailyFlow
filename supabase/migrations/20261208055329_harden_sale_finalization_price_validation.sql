create or replace function public.complete_sale(p_sale_id uuid)
returns table (completed_sale_id uuid, sale_number text, total_minor bigint)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_sale public.sales%rowtype;
  v_item record;
  v_subtotal bigint;
  v_discount bigint;
  v_tax bigint;
  v_total bigint;
  v_quantity_on_hand numeric(14,3);
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select s.* into v_sale
  from public.sales s
  where s.id = p_sale_id
  for update;

  if not found then
    raise exception 'sale_not_found' using errcode = 'P0002';
  end if;

  if v_sale.status <> 'draft' then
    raise exception 'sale_not_draft' using errcode = '22023';
  end if;

  if not private.has_permission(v_sale.organization_id, 'sales.manage')
     or not private.can_access_location(v_sale.location_id) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.sale_items si
    where si.sale_id = p_sale_id
      and si.organization_id = v_sale.organization_id
      and si.location_id = v_sale.location_id
  ) then
    raise exception 'sale_has_no_items' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.sale_items si
    left join public.products p
      on p.id = si.product_id
      and p.organization_id = si.organization_id
    where si.sale_id = p_sale_id
      and (si.product_id is null or p.id is null or p.is_active = false)
  ) then
    raise exception 'sale_contains_unavailable_product' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.sale_items si
    join public.products p
      on p.id = si.product_id
      and p.organization_id = si.organization_id
    where si.sale_id = p_sale_id
      and (
        si.unit_price_minor <> p.price_minor
        or si.discount_minor <> 0
        or si.tax_minor <> 0
      )
  ) then
    raise exception 'sale_price_or_adjustment_not_allowed' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.sale_items si
    where si.sale_id = p_sale_id
      and si.line_total_minor <>
        round(si.quantity * si.unit_price_minor)::bigint
  ) then
    raise exception 'invalid_sale_line_total' using errcode = '22023';
  end if;

  select
    coalesce(sum(round(si.quantity * si.unit_price_minor)::bigint), 0)::bigint,
    coalesce(sum(si.discount_minor), 0)::bigint,
    coalesce(sum(si.tax_minor), 0)::bigint,
    coalesce(sum(si.line_total_minor), 0)::bigint
  into v_subtotal, v_discount, v_tax, v_total
  from public.sale_items si
  where si.sale_id = p_sale_id
    and si.organization_id = v_sale.organization_id
    and si.location_id = v_sale.location_id;

  if v_total <> v_subtotal then
    raise exception 'invalid_sale_totals' using errcode = '22023';
  end if;

  for v_item in
    select si.product_id, sum(si.quantity)::numeric(14,3) as quantity
    from public.sale_items si
    join public.products p
      on p.id = si.product_id
      and p.organization_id = si.organization_id
    where si.sale_id = p_sale_id
      and si.organization_id = v_sale.organization_id
      and si.location_id = v_sale.location_id
      and p.track_inventory = true
    group by si.product_id
  loop
    if not exists (
      select 1 from public.inventory_levels il
      where il.organization_id = v_sale.organization_id
        and il.location_id = v_sale.location_id
        and il.product_id = v_item.product_id
    ) then
      raise exception 'insufficient_stock' using errcode = '22023';
    end if;

    insert into public.inventory_levels (
      organization_id, location_id, product_id, quantity_on_hand, quantity_reserved
    )
    values (
      v_sale.organization_id, v_sale.location_id, v_item.product_id, -v_item.quantity, 0
    )
    on conflict (organization_id, location_id, product_id)
    do update set
      quantity_on_hand = public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand,
      updated_at = now()
    where public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand
      >= public.inventory_levels.quantity_reserved
    returning public.inventory_levels.quantity_on_hand into v_quantity_on_hand;

    if not found then
      raise exception 'insufficient_stock_or_reserved_quantity' using errcode = '22023';
    end if;

    insert into public.inventory_movements (
      organization_id, location_id, product_id, movement_type,
      quantity_delta, reference_type, reference_id, created_by
    )
    values (
      v_sale.organization_id, v_sale.location_id, v_item.product_id, 'sale',
      -v_item.quantity, 'sale', p_sale_id, v_user_id
    );
  end loop;

  update public.sales
  set subtotal_minor = v_subtotal,
      discount_minor = v_discount,
      tax_minor = v_tax,
      total_minor = v_total,
      status = 'completed',
      sold_at = now(),
      updated_at = now()
  where id = p_sale_id;

  return query select v_sale.id, v_sale.sale_number, v_total;
end;
$function$;

revoke all on function public.complete_sale(uuid) from public, anon;
grant execute on function public.complete_sale(uuid) to authenticated;
