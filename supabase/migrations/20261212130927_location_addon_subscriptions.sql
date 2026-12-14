-- One active add-on subscription grants one additional establishment.
-- The first establishment is included in the base organization account.
create table public.location_addon_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null default 'saspay' check (provider = 'saspay'),
  provider_payment_id text unique,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'past_due', 'canceled', 'expired', 'refunded')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint active_location_addon_has_period
    check (status <> 'active' or current_period_end is not null)
);

create index location_addon_subscriptions_org_status_idx
  on public.location_addon_subscriptions (organization_id, status, current_period_end);

alter table public.locations
  add column subscription_id uuid
  references public.location_addon_subscriptions(id) on delete restrict;

create unique index locations_subscription_id_unique
  on public.locations (subscription_id)
  where subscription_id is not null;

alter table public.location_addon_subscriptions enable row level security;

revoke all on public.location_addon_subscriptions from anon, authenticated;
grant select on public.location_addon_subscriptions to authenticated;
grant all on public.location_addon_subscriptions to service_role;

create policy "organization managers can read location subscriptions"
  on public.location_addon_subscriptions
  for select
  to authenticated
  using (private.can_manage_org(organization_id));

drop policy if exists "managers can create locations" on public.locations;

create policy "managers can create subscribed additional locations"
  on public.locations
  for insert
  to authenticated
  with check (
    private.can_manage_org(organization_id)
    and is_primary = false
    and subscription_id is not null
    and exists (
      select 1
      from public.location_addon_subscriptions s
      where s.id = subscription_id
        and s.organization_id = locations.organization_id
        and s.status = 'active'
        and s.current_period_end > now()
    )
  );

create or replace function private.guard_location_billing_fields()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_user not in ('postgres', 'service_role')
     and (
       new.subscription_id is distinct from old.subscription_id
       or new.is_primary is distinct from old.is_primary
     ) then
    raise exception 'location_billing_fields_are_managed_by_billing'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists guard_location_billing_fields on public.locations;
create trigger guard_location_billing_fields
before update on public.locations
for each row execute function private.guard_location_billing_fields();
