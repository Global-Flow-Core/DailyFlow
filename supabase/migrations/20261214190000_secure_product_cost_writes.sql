-- Protect product acquisition costs from users who can manage the catalogue
-- but are not allowed to view company finances.
begin;

create or replace function public.create_product(
  p_organization_id uuid,
  p_category_id uuid,
  p_name text,
  p_sku text,
  p_barcode text,
  p_description text,
  p_unit_code text,
  p_price_minor bigint,
  p_cost_minor bigint,
  p_track_inventory boolean
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_product_id uuid;
  v_can_view_finances boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'products.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_can_view_finances := private.has_permission(p_organization_id, 'finances.read');

  if p_cost_minor is not null and not v_can_view_finances then
    raise exception 'finance_permission_required' using errcode = '42501';
  end if;

  if p_name is null or length(trim(p_name)) not between 2 and 180
     or p_unit_code is null or p_unit_code !~ '^[a-zA-Z0-9_-]{1,24}$'
     or p_price_minor is null or p_price_minor < 0
     or (p_cost_minor is not null and p_cost_minor < 0)
     or (p_sku is not null and length(trim(p_sku)) > 64)
     or (p_barcode is not null and length(trim(p_barcode)) > 64)
     or (p_description is not null and length(p_description) > 1000) then
    raise exception 'invalid_product' using errcode = '22023';
  end if;

  if p_category_id is not null and not exists (
    select 1 from public.product_categories c
    where c.id = p_category_id
      and c.organization_id = p_organization_id
      and c.is_active = true
  ) then
    raise exception 'invalid_product_category' using errcode = '22023';
  end if;

  insert into public.products (
    organization_id, category_id, name, sku, barcode, description,
    unit_code, price_minor, cost_minor, track_inventory, is_active, created_by
  ) values (
    p_organization_id, p_category_id, trim(p_name),
    nullif(trim(coalesce(p_sku, '')), ''),
    nullif(trim(coalesce(p_barcode, '')), ''),
    nullif(trim(coalesce(p_description, '')), ''),
    p_unit_code, p_price_minor,
    case when v_can_view_finances then p_cost_minor else null end,
    coalesce(p_track_inventory, true), true, (select auth.uid())
  )
  returning id into v_product_id;

  return v_product_id;
end;
$function$;

revoke all on function public.create_product(uuid, uuid, text, text, text, text, text, bigint, bigint, boolean) from public, anon;
grant execute on function public.create_product(uuid, uuid, text, text, text, text, text, bigint, bigint, boolean) to authenticated;

-- Remove broad table-level writes, then grant only non-sensitive product columns.
revoke insert, update on public.products from authenticated;
grant insert (
  organization_id, category_id, sku, barcode, name, description,
  unit_code, price_minor, track_inventory, is_active, created_by
) on public.products to authenticated;
grant update (
  category_id, sku, barcode, name, description,
  unit_code, price_minor, track_inventory, is_active
) on public.products to authenticated;

commit;
