-- Subscription catalog and organization entitlements.
-- Payments are intentionally not activated by this migration.

create table public.subscription_plans (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  name text not null,
  monthly_price_xof bigint,
  max_locations smallint,
  features jsonb not null default '{}'::jsonb check (jsonb_typeof(features) = 'object'),
  sort_order smallint not null,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_plans_price_nonnegative check (monthly_price_xof is null or monthly_price_xof >= 0),
  constraint subscription_plans_locations_positive check (max_locations is null or max_locations > 0)
);

insert into public.subscription_plans (code, name, monthly_price_xof, max_locations, features, sort_order)
values
  ('free', 'Free', 0, 2, '{
    "dashboard.basic": true,
    "commerce.core": true,
    "finance.basic": true,
    "employees.basic": true,
    "permissions.basic": true,
    "reports.basic": true,
    "ai.basic": true
  }'::jsonb, 1),
  ('standard', 'Standard', 15000, 5, '{
    "dashboard.basic": true,
    "commerce.core": true,
    "finance.basic": true,
    "employees.basic": true,
    "permissions.basic": true,
    "reports.basic": true,
    "ai.basic": true,
    "locations.centralized": true,
    "permissions.custom": true,
    "reports.multi_location": true,
    "alerts.stock_expense": true,
    "exports.pdf_excel": true,
    "audit.history": true,
    "ai.standard": true
  }'::jsonb, 2),
  ('premium', 'Premium', 35000, 15, '{
    "dashboard.basic": true,
    "commerce.core": true,
    "finance.basic": true,
    "employees.basic": true,
    "permissions.basic": true,
    "reports.basic": true,
    "ai.basic": true,
    "locations.centralized": true,
    "permissions.custom": true,
    "reports.multi_location": true,
    "alerts.stock_expense": true,
    "exports.pdf_excel": true,
    "audit.history": true,
    "ai.standard": true,
    "analytics.advanced": true,
    "ai.advanced": true,
    "forecast.sales_cashflow": true,
    "hr.advanced": true,
    "employees.performance": true,
    "automation.standard": true,
    "alerts.smart": true
  }'::jsonb, 3),
  ('ultimate', 'Ultimate', 65000, 25, '{
    "dashboard.basic": true,
    "commerce.core": true,
    "finance.basic": true,
    "employees.basic": true,
    "permissions.basic": true,
    "reports.basic": true,
    "ai.basic": true,
    "locations.centralized": true,
    "permissions.custom": true,
    "reports.multi_location": true,
    "alerts.stock_expense": true,
    "exports.pdf_excel": true,
    "audit.history": true,
    "ai.standard": true,
    "analytics.advanced": true,
    "ai.advanced": true,
    "forecast.sales_cashflow": true,
    "hr.advanced": true,
    "employees.performance": true,
    "automation.standard": true,
    "alerts.smart": true,
    "ai.predictive": true,
    "automation.custom": true,
    "budgets.advanced": true,
    "reports.consolidated": true,
    "audit.detailed": true,
    "dashboards.custom": true,
    "organizations.multi_company": true
  }'::jsonb, 4),
  ('enterprise', 'Enterprise', null, null, '{
    "dashboard.basic": true,
    "commerce.core": true,
    "finance.basic": true,
    "employees.basic": true,
    "permissions.basic": true,
    "reports.basic": true,
    "ai.basic": true,
    "locations.centralized": true,
    "permissions.custom": true,
    "reports.multi_location": true,
    "alerts.stock_expense": true,
    "exports.pdf_excel": true,
    "audit.history": true,
    "ai.standard": true,
    "analytics.advanced": true,
    "ai.advanced": true,
    "forecast.sales_cashflow": true,
    "hr.advanced": true,
    "employees.performance": true,
    "automation.standard": true,
    "alerts.smart": true,
    "ai.predictive": true,
    "automation.custom": true,
    "budgets.advanced": true,
    "reports.consolidated": true,
    "audit.detailed": true,
    "dashboards.custom": true,
    "organizations.multi_company": true,
    "integrations.api": true,
    "support.priority": true,
    "custom.development": true
  }'::jsonb, 5)
on conflict (code) do update
set name = excluded.name,
    monthly_price_xof = excluded.monthly_price_xof,
    max_locations = excluded.max_locations,
    features = excluded.features,
    sort_order = excluded.sort_order,
    is_public = excluded.is_public,
    updated_at = now();

create table public.organization_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_code text not null default 'free' references public.subscription_plans(code),
  status text not null default 'active'
    check (status in ('active', 'trialing', 'past_due', 'canceled', 'suspended')),
  billing_interval text not null default 'monthly'
    check (billing_interval in ('monthly')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  max_locations_override smallint,
  provider text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_subscriptions_location_override_positive
    check (max_locations_override is null or max_locations_override > 0),
  constraint organization_subscriptions_provider_pair
    check ((provider is null) = (provider_subscription_id is null))
);

create unique index organization_subscriptions_provider_id_uidx
  on public.organization_subscriptions(provider, provider_subscription_id)
  where provider is not null and provider_subscription_id is not null;

alter table public.subscription_plans enable row level security;
alter table public.organization_subscriptions enable row level security;

create policy "authenticated users can read public subscription plans"
  on public.subscription_plans
  for select
  to authenticated
  using (is_public = true);

create policy "organization members can read their subscription"
  on public.organization_subscriptions
  for select
  to authenticated
  using (private.is_org_member(organization_id));

revoke all on public.subscription_plans from anon, authenticated;
grant select on public.subscription_plans to authenticated;
revoke all on public.organization_subscriptions from anon, authenticated;
grant select on public.organization_subscriptions to authenticated;

create or replace function private.create_default_org_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.organization_subscriptions (organization_id, plan_code, status)
  values (new.id, 'free', 'active')
  on conflict (organization_id) do nothing;
  return new;
end;
$function$;

revoke all on function private.create_default_org_subscription() from public, anon, authenticated;

create trigger organizations_create_default_subscription
  after insert on public.organizations
  for each row execute function private.create_default_org_subscription();

insert into public.organization_subscriptions (organization_id, plan_code, status)
select o.id, 'free', 'active'
from public.organizations o
on conflict (organization_id) do nothing;

create or replace function private.can_add_org_location(p_organization_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_max_locations integer;
  v_active_locations integer;
begin
  if (select auth.uid()) is null
     or p_organization_id is null
     or not private.can_manage_org(p_organization_id) then
    return false;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id::text, 0)
  );

  select
    case
      when s.status in ('active', 'trialing')
       and (s.current_period_end is null or s.current_period_end > now())
      then coalesce(s.max_locations_override, p.max_locations)
      else 2
    end
  into v_max_locations
  from public.organizations o
  left join public.organization_subscriptions s on s.organization_id = o.id
  left join public.subscription_plans p on p.code = s.plan_code
  where o.id = p_organization_id;

  if v_max_locations is null then
    return false;
  end if;

  select count(*)::integer
  into v_active_locations
  from public.locations l
  where l.organization_id = p_organization_id
    and l.is_active = true;

  return v_active_locations < v_max_locations;
end;
$function$;

revoke all on function private.can_add_org_location(uuid) from public, anon;
grant execute on function private.can_add_org_location(uuid) to authenticated;

create policy "managers can create included locations within plan limit"
  on public.locations
  for insert
  to authenticated
  with check (
    private.can_manage_org(organization_id)
    and is_primary = false
    and subscription_id is null
    and private.can_add_org_location(organization_id)
  );

comment on table public.subscription_plans is
  'DailyFlow monthly plan catalog. Numeric AI quotas are intentionally not configured until product limits are approved.';
comment on table public.organization_subscriptions is
  'Current organization plan and billing state. Client roles can read but cannot mutate subscription state.';
