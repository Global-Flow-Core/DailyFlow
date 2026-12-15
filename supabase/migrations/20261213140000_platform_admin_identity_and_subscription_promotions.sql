-- Platform administration is separate from tenant organization roles.
-- No authenticated user can grant or revoke platform access. Provision the first
-- super_admin manually through the Supabase SQL editor using a trusted auth.users.id.

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete restrict,
  access_level text not null check (access_level in ('super_admin', 'billing_admin', 'support_admin')),
  is_active boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;
grant select on public.platform_admins to authenticated;

create policy platform_admins_read_self
  on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function private.current_platform_admin_level()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select pa.access_level
  from public.platform_admins pa
  where pa.user_id = (select auth.uid())
    and pa.is_active = true
  limit 1;
$function$;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.current_platform_admin_level() is not null;
$function$;

revoke all on function private.current_platform_admin_level() from public, anon;
revoke all on function private.is_platform_admin() from public, anon;
grant execute on function private.current_platform_admin_level() to authenticated;
grant execute on function private.is_platform_admin() to authenticated;

-- Expose only the caller's own platform level through the PostgREST public schema.
create or replace function public.current_platform_admin_level()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select private.current_platform_admin_level();
$function$;

revoke all on function public.current_platform_admin_level() from public, anon;
grant execute on function public.current_platform_admin_level() to authenticated;

create table public.platform_subscription_promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  description text,
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,63}$'),
  discount_type text not null check (discount_type in ('percentage', 'fixed_amount')),
  discount_value numeric(14,2) not null check (discount_value > 0),
  eligible_plan_codes text[] not null check (cardinality(eligible_plan_codes) between 1 and 5),
  starts_at timestamptz,
  ends_at timestamptz,
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  max_redemptions_per_org integer check (max_redemptions_per_org is null or max_redemptions_per_org > 0),
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'active', 'paused', 'expired', 'archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_promotion_dates_order check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint platform_promotion_percentage_limit check (discount_type <> 'percentage' or discount_value <= 100),
  constraint platform_promotion_fixed_xof_integer check (discount_type <> 'fixed_amount' or discount_value = trunc(discount_value))
);

create index platform_subscription_promotions_status_dates_idx
  on public.platform_subscription_promotions(status, starts_at, ends_at);

alter table public.platform_subscription_promotions enable row level security;
revoke all on public.platform_subscription_promotions from public, anon, authenticated;
grant select on public.platform_subscription_promotions to authenticated;

create policy platform_subscription_promotions_admin_read
  on public.platform_subscription_promotions
  for select to authenticated
  using (private.is_platform_admin());

create or replace function public.create_platform_subscription_promotion(
  p_name text,
  p_description text,
  p_code text,
  p_discount_type text,
  p_discount_value numeric,
  p_eligible_plan_codes text[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_max_redemptions integer,
  p_max_redemptions_per_org integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_promotion_id uuid;
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if private.current_platform_admin_level() not in ('super_admin', 'billing_admin') then
    raise exception 'Platform billing administrator required' using errcode = '42501';
  end if;

  if p_name is null or length(trim(p_name)) not between 2 and 160
     or v_code !~ '^[A-Z0-9][A-Z0-9_-]{2,63}$'
     or p_discount_type not in ('percentage', 'fixed_amount')
     or p_discount_value is null or p_discount_value <= 0
     or (p_discount_type = 'percentage' and p_discount_value > 100)
     or (p_discount_type = 'fixed_amount' and p_discount_value <> trunc(p_discount_value))
     or p_eligible_plan_codes is null
     or cardinality(p_eligible_plan_codes) not between 1 and 5
     or (p_starts_at is not null and p_ends_at is not null and p_ends_at <= p_starts_at)
     or (p_max_redemptions is not null and p_max_redemptions <= 0)
     or (p_max_redemptions_per_org is not null and p_max_redemptions_per_org <= 0) then
    raise exception 'Invalid promotion details' using errcode = '22023';
  end if;

  if cardinality(p_eligible_plan_codes) <> (
    select count(distinct plan_code) from unnest(p_eligible_plan_codes) as plan_code
  ) then
    raise exception 'Duplicate eligible plan' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_eligible_plan_codes) as requested(plan_code)
    left join public.subscription_plans plan on plan.code = requested.plan_code
    where plan.code is null
  ) then
    raise exception 'Unknown eligible plan' using errcode = '22023';
  end if;

  insert into public.platform_subscription_promotions (
    name, description, code, discount_type, discount_value,
    eligible_plan_codes, starts_at, ends_at, max_redemptions,
    max_redemptions_per_org, status, created_by
  ) values (
    trim(p_name), nullif(trim(coalesce(p_description, '')), ''), v_code,
    p_discount_type, p_discount_value, p_eligible_plan_codes,
    p_starts_at, p_ends_at, p_max_redemptions,
    p_max_redemptions_per_org, 'draft', v_user_id
  )
  returning id into v_promotion_id;

  return v_promotion_id;
end;
$function$;

revoke all on function public.create_platform_subscription_promotion(text,text,text,text,numeric,text[],timestamptz,timestamptz,integer,integer) from public, anon;
grant execute on function public.create_platform_subscription_promotion(text,text,text,text,numeric,text[],timestamptz,timestamptz,integer,integer) to authenticated;

comment on table public.platform_admins is
  'Global Flow Core IX platform administrators; never derived from organization roles. Provision or revoke only with trusted database-owner access.';
comment on table public.platform_subscription_promotions is
  'Platform subscription offers. Draft records only; no billing redemption or subscription price changes are performed by this schema.';
