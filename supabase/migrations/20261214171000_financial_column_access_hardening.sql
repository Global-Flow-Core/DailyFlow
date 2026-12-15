-- Protect financial columns from direct PostgREST reads.
-- Financial users receive narrowly scoped, permission-checked RPC projections instead.

create or replace function public.get_sales_financial_rows(
  p_organization_id uuid,
  p_location_id uuid
)
returns table (
  id uuid,
  sale_number text,
  customer_id uuid,
  status text,
  currency character(3),
  total_minor bigint,
  paid_minor bigint,
  sold_at timestamptz,
  created_at timestamptz,
  item_count bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'sales.read')
     or not private.has_permission(p_organization_id, 'finances.read')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.locations l
    where l.id = p_location_id
      and l.organization_id = p_organization_id
      and l.is_active = true
  ) then
    raise exception 'location_not_available' using errcode = '42501';
  end if;

  return query
    select
      s.id,
      s.sale_number,
      s.customer_id,
      s.status,
      s.currency,
      s.total_minor,
      s.paid_minor,
      s.sold_at,
      s.created_at,
      (select count(*)::bigint
       from public.sale_items si
       where si.sale_id = s.id
         and si.organization_id = p_organization_id
         and si.location_id = p_location_id) as item_count
    from public.sales s
    where s.organization_id = p_organization_id
      and s.location_id = p_location_id
    order by s.sold_at desc nulls last, s.created_at desc
    limit 50;
end;
$function$;

revoke all on function public.get_sales_financial_rows(uuid, uuid) from public, anon;
grant execute on function public.get_sales_financial_rows(uuid, uuid) to authenticated;

create or replace function public.get_product_costs(
  p_organization_id uuid
)
returns table (
  product_id uuid,
  cost_minor bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'products.read')
     or not private.has_permission(p_organization_id, 'finances.read') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
    select p.id, p.cost_minor
    from public.products p
    where p.organization_id = p_organization_id;
end;
$function$;

revoke all on function public.get_product_costs(uuid) from public, anon;
grant execute on function public.get_product_costs(uuid) to authenticated;

-- Column-level REVOKE does not override a table-level SELECT grant.
-- Remove broad table grants first, then expose only non-financial columns.
revoke select on public.sales, public.products, public.sale_items, public.sale_payments
  from authenticated;

grant select (
  id, organization_id, location_id, customer_id, sale_number, status,
  notes, sold_at, created_by, created_at, updated_at
) on public.sales to authenticated;

grant select (
  id, organization_id, category_id, sku, barcode, name, description,
  unit_code, price_minor, track_inventory, is_active, created_by, created_at, updated_at
) on public.products to authenticated;

grant select (
  id, organization_id, location_id, sale_id, product_id,
  product_name_snapshot, sku_snapshot, quantity, created_at
) on public.sale_items to authenticated;

grant select (
  id, organization_id, location_id, sale_id, status, created_by, created_at
) on public.sale_payments to authenticated;
