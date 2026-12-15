-- Add a dedicated permission for managing company commercial promotions.
insert into public.permissions (code, name, description)
values (
  'promotions.manage',
  'Gérer les promotions',
  'Créer, modifier et archiver les promotions commerciales de l’entreprise'
)
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code in ('owner', 'admin')
  and p.code = 'promotions.manage'
on conflict do nothing;

-- Create a promotion and its optional location targeting in one transaction.
create or replace function public.create_organization_promotion(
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
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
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

  insert into public.organization_promotions (
    organization_id, name, description, code, discount_type, discount_value,
    starts_at, ends_at, minimum_order_minor, max_redemptions, status, created_by
  ) values (
    p_organization_id, trim(p_name), nullif(trim(coalesce(p_description, '')), ''),
    nullif(upper(trim(coalesce(p_code, ''))), ''), p_discount_type, p_discount_value,
    p_starts_at, p_ends_at, p_minimum_order_minor, p_max_redemptions, 'draft',
    (select auth.uid())
  ) returning id into v_id;

  if p_location_ids is not null and cardinality(p_location_ids) > 0 then
    insert into public.organization_promotion_locations (
      promotion_id, organization_id, location_id
    )
    select v_id, p_organization_id, requested.location_id
    from unnest(p_location_ids) as requested(location_id);
  end if;

  return v_id;
end;
$function$;

revoke all on function public.create_organization_promotion(uuid,text,text,text,text,numeric,timestamptz,timestamptz,bigint,integer,uuid[]) from public, anon;
grant execute on function public.create_organization_promotion(uuid,text,text,text,text,numeric,timestamptz,timestamptz,bigint,integer,uuid[]) to authenticated;


-- All writes go through the validated transactional RPC. Clients can only read
-- rows allowed by RLS; direct table writes remain unavailable.
revoke insert, update, delete
  on public.organization_promotions, public.organization_promotion_locations
  from authenticated, anon, public;
grant select
  on public.organization_promotions, public.organization_promotion_locations
  to authenticated;
