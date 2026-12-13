-- Secure editing and lifecycle controls for company promotions.
-- Editing is limited to draft/paused offers. Activation remains disabled until
-- the sales discount calculation and redemption ledger are implemented.

create or replace function public.update_organization_promotion(
  p_promotion_id uuid,
  p_organization_id uuid,
  p_name text,
  p_description text,
  p_code text,
  p_discount_type text,
  p_discount_value numeric,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_minimum_order_minor bigint,
  p_max_redemptions integer,
  p_location_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status text;
  v_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id, 'promotions.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_name is null or length(trim(p_name)) not between 2 and 160
     or (p_description is not null and length(trim(p_description)) > 1000)
     or (p_code is not null and length(trim(p_code)) not between 1 and 64)
     or p_discount_type not in ('percentage', 'fixed_amount')
     or p_discount_value is null or p_discount_value <= 0
     or (p_discount_type = 'percentage' and p_discount_value > 100)
     or (p_starts_at is not null and p_ends_at is not null and p_ends_at <= p_starts_at)
     or (p_minimum_order_minor is not null and p_minimum_order_minor < 0)
     or (p_max_redemptions is not null and p_max_redemptions <= 0)
     or (p_location_ids is not null and cardinality(p_location_ids) > 20) then
    raise exception 'invalid_promotion' using errcode = '22023';
  end if;

  select status into v_status
  from public.organization_promotions
  where id = p_promotion_id and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'promotion_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('draft', 'paused') then
    raise exception 'promotion_not_editable' using errcode = '55000';
  end if;

  if p_location_ids is not null and cardinality(p_location_ids) > 0 then
    select count(distinct requested.location_id)::integer into v_count
    from unnest(p_location_ids) as requested(location_id)
    join public.locations l
      on l.id = requested.location_id
     and l.organization_id = p_organization_id
     and l.is_active = true
    where private.can_access_location(l.id);
    if v_count <> cardinality(p_location_ids) then
      raise exception 'invalid_promotion_locations' using errcode = '42501';
    end if;
  end if;

  update public.organization_promotions
  set name = trim(p_name),
      description = nullif(trim(coalesce(p_description, '')), ''),
      code = nullif(upper(trim(coalesce(p_code, ''))), ''),
      discount_type = p_discount_type,
      discount_value = p_discount_value,
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      minimum_order_minor = p_minimum_order_minor,
      max_redemptions = p_max_redemptions,
      updated_at = now()
  where id = p_promotion_id and organization_id = p_organization_id;

  delete from public.organization_promotion_locations
  where promotion_id = p_promotion_id and organization_id = p_organization_id;

  if p_location_ids is not null and cardinality(p_location_ids) > 0 then
    insert into public.organization_promotion_locations (
      promotion_id, organization_id, location_id
    )
    select p_promotion_id, p_organization_id, requested.location_id
    from unnest(p_location_ids) as requested(location_id);
  end if;
end;
$function$;

create or replace function public.set_organization_promotion_status(
  p_promotion_id uuid,
  p_organization_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_status text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id, 'promotions.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status not in ('paused', 'archived') then
    raise exception 'invalid_promotion_status' using errcode = '22023';
  end if;

  select status into v_current_status
  from public.organization_promotions
  where id = p_promotion_id and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'promotion_not_found' using errcode = 'P0002';
  end if;
  if v_current_status = 'archived' then
    raise exception 'promotion_already_archived' using errcode = '55000';
  end if;
  if p_status = 'paused' and v_current_status <> 'active' then
    raise exception 'only_active_promotions_can_be_paused' using errcode = '55000';
  end if;

  update public.organization_promotions
  set status = p_status, updated_at = now()
  where id = p_promotion_id and organization_id = p_organization_id;
end;
$function$;

revoke all on function public.update_organization_promotion(uuid,uuid,text,text,text,text,numeric,timestamptz,timestamptz,bigint,integer,uuid[]) from public, anon;
revoke all on function public.set_organization_promotion_status(uuid,uuid,text) from public, anon;
grant execute on function public.update_organization_promotion(uuid,uuid,text,text,text,text,numeric,timestamptz,timestamptz,bigint,integer,uuid[]) to authenticated;
grant execute on function public.set_organization_promotion_status(uuid,uuid,text) to authenticated;
