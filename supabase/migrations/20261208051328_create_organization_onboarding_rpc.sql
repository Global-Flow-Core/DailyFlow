-- DailyFlow Phase 1D: atomically create a company, its first establishment,
-- the owner's organization membership, and default organization settings.
-- Apply only after review; the function is additive and does not alter existing rows.

create or replace function public.create_organization_with_location(
  p_organization_name text,
  p_legal_name text,
  p_country_code text,
  p_base_currency text,
  p_timezone text,
  p_location_name text,
  p_location_code text,
  p_address_line text,
  p_city text
)
returns table (
  organization_id uuid,
  location_id uuid,
  organization_slug text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_organization_id uuid;
  v_location_id uuid;
  v_owner_role_id uuid;
  v_slug_base text;
  v_slug text;
  v_country_code text := upper(trim(p_country_code));
  v_currency text := upper(trim(p_base_currency));
  v_timezone text := coalesce(nullif(trim(p_timezone), ''), 'Africa/Abidjan');
  v_location_code text := upper(trim(p_location_code));
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if p_organization_name is null
     or length(trim(p_organization_name)) not between 2 and 160 then
    raise exception 'invalid_organization_name' using errcode = '22023';
  end if;

  if p_location_name is null
     or length(trim(p_location_name)) not between 2 and 160 then
    raise exception 'invalid_location_name' using errcode = '22023';
  end if;

  if v_country_code is null or v_country_code !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;

  if v_currency is null or v_currency not in ('XOF', 'XAF', 'NGN', 'GHS', 'KES', 'USD', 'EUR') then
    raise exception 'unsupported_base_currency' using errcode = '22023';
  end if;

  if v_location_code is null or v_location_code !~ '^[A-Z0-9_-]{2,32}$' then
    raise exception 'invalid_location_code' using errcode = '22023';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names tz where tz.name = v_timezone
  ) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;

  v_slug_base := regexp_replace(lower(trim(p_organization_name)), '[^a-z0-9]+', '-', 'g');
  v_slug_base := trim(both '-' from v_slug_base);
  if v_slug_base = '' then
    v_slug_base := 'company';
  end if;
  v_slug := left(v_slug_base, 120) || '-' ||
    left(replace(gen_random_uuid()::text, '-', ''), 8);

  select r.id into v_owner_role_id
  from public.roles r
  where r.code = 'owner';

  if v_owner_role_id is null then
    raise exception 'owner_role_not_configured' using errcode = '55000';
  end if;

  insert into public.organizations (
    owner_user_id, name, legal_name, slug, country_code, base_currency, timezone
  )
  values (
    v_user_id,
    trim(p_organization_name),
    nullif(trim(coalesce(p_legal_name, '')), ''),
    v_slug,
    v_country_code,
    v_currency,
    v_timezone
  )
  returning id into v_organization_id;

  insert into public.locations (
    organization_id, name, code, address_line, city,
    country_code, timezone, is_primary, is_active
  )
  values (
    v_organization_id,
    trim(p_location_name),
    v_location_code,
    nullif(trim(coalesce(p_address_line, '')), ''),
    nullif(trim(coalesce(p_city, '')), ''),
    v_country_code,
    v_timezone,
    true,
    true
  )
  returning id into v_location_id;

  insert into public.organization_members (
    organization_id, user_id, role_id, status, joined_at
  )
  values (
    v_organization_id, v_user_id, v_owner_role_id, 'active', now()
  );

  insert into public.organization_settings (organization_id, settings)
  values (v_organization_id, '{}'::jsonb);

  return query
  select v_organization_id, v_location_id, v_slug;
end;
$function$;

revoke all on function public.create_organization_with_location(
  text, text, text, text, text, text, text, text, text
) from public, anon;

grant execute on function public.create_organization_with_location(
  text, text, text, text, text, text, text, text, text
) to authenticated;
