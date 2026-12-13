-- DailyFlow company promotions: isolated by organization and optionally by location.
-- Prepared for development only. Do not apply to the production Supabase project yet.

create table public.organization_promotions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 160),
  description text,
  code text,
  discount_type text not null check (discount_type in ('percentage', 'fixed_amount')),
  discount_value numeric(14,2) not null check (discount_value > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft', 'active', 'paused', 'archived')),
  minimum_order_minor bigint check (minimum_order_minor is null or minimum_order_minor >= 0),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_promotions_date_order
    check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint organization_promotions_percentage_limit
    check (discount_type <> 'percentage' or discount_value <= 100),
  constraint organization_promotions_code_not_blank
    check (code is null or length(btrim(code)) between 1 and 64),
  unique (id, organization_id)
);

create unique index organization_promotions_org_code_unique
  on public.organization_promotions (organization_id, lower(code))
  where code is not null;

create index organization_promotions_org_status_idx
  on public.organization_promotions (organization_id, status, created_at desc);

create table public.organization_promotion_locations (
  promotion_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (promotion_id, location_id),
  foreign key (promotion_id, organization_id)
    references public.organization_promotions(id, organization_id) on delete cascade,
  foreign key (location_id, organization_id)
    references public.locations(id, organization_id) on delete cascade
);

create index organization_promotion_locations_org_location_idx
  on public.organization_promotion_locations (organization_id, location_id);

alter table public.organization_promotions enable row level security;
alter table public.organization_promotion_locations enable row level security;

revoke all on public.organization_promotions from public, anon, authenticated;
revoke all on public.organization_promotion_locations from public, anon, authenticated;

grant select, insert, update, delete
  on public.organization_promotions to authenticated;
grant select, insert, delete
  on public.organization_promotion_locations to authenticated;

-- The initial UI is intentionally limited to members with the existing
-- members.manage permission until a dedicated promotions.manage permission
-- is introduced through the project's role/permission catalogue migration.
create policy organization_promotions_read
  on public.organization_promotions
  for select to authenticated
  using (private.has_permission(organization_id, 'promotions.manage'));

create policy organization_promotions_insert
  on public.organization_promotions
  for insert to authenticated
  with check (
    private.has_permission(organization_id, 'promotions.manage')
    and created_by = (select auth.uid())
  );

create policy organization_promotions_update
  on public.organization_promotions
  for update to authenticated
  using (private.has_permission(organization_id, 'promotions.manage'))
  with check (private.has_permission(organization_id, 'promotions.manage'));

create policy organization_promotions_delete
  on public.organization_promotions
  for delete to authenticated
  using (private.has_permission(organization_id, 'promotions.manage'));

create policy organization_promotion_locations_manage
  on public.organization_promotion_locations
  for all to authenticated
  using (private.has_permission(organization_id, 'promotions.manage'))
  with check (private.has_permission(organization_id, 'promotions.manage'));
