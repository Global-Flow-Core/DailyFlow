-- DailyFlow Phase 2A: commerce foundation.
-- Additive schema only. This migration is intentionally NOT applied yet.
-- Products, categories, customers and suppliers are organization-wide.
-- Sales, payments and stock are scoped to an authorized establishment.

create or replace function private.has_permission(
  p_organization_id uuid,
  p_permission_code text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    private.is_org_owner(p_organization_id)
    or exists (
      select 1
      from public.organization_members m
      join public.role_permissions rp on rp.role_id = m.role_id
      join public.permissions p on p.id = rp.permission_id
      where m.organization_id = p_organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and p.code = p_permission_code
    );
$function$;

revoke all on function private.has_permission(uuid, text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.has_permission(uuid, text) to authenticated;

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text,
  color text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_categories_id_organization_key unique (id, organization_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid,
  sku text check (sku is null or char_length(trim(sku)) between 1 and 64),
  barcode text check (barcode is null or char_length(trim(barcode)) between 1 and 64),
  name text not null check (char_length(trim(name)) between 2 and 160),
  description text,
  unit text not null default 'unit' check (char_length(trim(unit)) between 1 and 32),
  purchase_price numeric(18,2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(18,2) not null default 0 check (selling_price >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  track_stock boolean not null default true,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_id_organization_key unique (id, organization_id),
  constraint products_category_organization_fkey
    foreign key (category_id, organization_id)
    references public.product_categories(id, organization_id)
    on delete restrict
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 160),
  company_name text,
  email text,
  phone text,
  address_line text,
  city text,
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_id_organization_key unique (id, organization_id)
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 160),
  company_name text,
  email text,
  phone text,
  address_line text,
  city text,
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint suppliers_id_organization_key unique (id, organization_id)
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  customer_id uuid,
  sale_number text not null default (
    'DF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  ),
  status text not null default 'draft'
    check (status in ('draft', 'confirmed', 'completed', 'cancelled', 'refunded')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'partial', 'paid', 'refunded')),
  subtotal numeric(18,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(18,2) not null default 0 check (discount_total >= 0),
  tax_total numeric(18,2) not null default 0 check (tax_total >= 0),
  total numeric(18,2) not null default 0 check (total >= 0),
  currency char(3) not null check (currency in ('XOF', 'XAF', 'NGN', 'GHS', 'KES', 'USD', 'EUR')),
  sold_at timestamptz not null default now(),
  notes text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_id_organization_location_key unique (id, organization_id, location_id),
  constraint sales_location_organization_fkey
    foreign key (location_id, organization_id)
    references public.locations(id, organization_id)
    on delete restrict,
  constraint sales_customer_organization_fkey
    foreign key (customer_id, organization_id)
    references public.customers(id, organization_id)
    on delete restrict,
  constraint sales_number_organization_key unique (organization_id, sale_number)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  sale_id uuid not null,
  product_id uuid not null,
  position integer not null default 0 check (position >= 0),
  quantity numeric(18,3) not null check (quantity > 0),
  unit_price numeric(18,2) not null check (unit_price >= 0),
  discount_amount numeric(18,2) not null default 0 check (discount_amount >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  tax_amount numeric(18,2) not null default 0 check (tax_amount >= 0),
  line_total numeric(18,2) not null check (line_total >= 0),
  product_snapshot jsonb not null default '{}'::jsonb
    check (jsonb_typeof(product_snapshot) = 'object'),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sale_items_sale_organization_location_fkey
    foreign key (sale_id, organization_id, location_id)
    references public.sales(id, organization_id, location_id)
    on delete restrict,
  constraint sale_items_product_organization_fkey
    foreign key (product_id, organization_id)
    references public.products(id, organization_id)
    on delete restrict
);

create table public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  sale_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null check (currency in ('XOF', 'XAF', 'NGN', 'GHS', 'KES', 'USD', 'EUR')),
  payment_method text not null
    check (payment_method in ('cash', 'mobile_money', 'bank_transfer', 'card', 'other')),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'failed', 'refunded')),
  reference text,
  paid_at timestamptz,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint sale_payments_sale_organization_location_fkey
    foreign key (sale_id, organization_id, location_id)
    references public.sales(id, organization_id, location_id)
    on delete restrict
);

create table public.stock_balances (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  product_id uuid not null,
  quantity numeric(18,3) not null default 0 check (quantity >= 0),
  reserved_quantity numeric(18,3) not null default 0
    check (reserved_quantity >= 0 and reserved_quantity <= quantity),
  reorder_level numeric(18,3) not null default 0 check (reorder_level >= 0),
  updated_at timestamptz not null default now(),
  constraint stock_balances_org_location_product_key
    unique (organization_id, location_id, product_id),
  constraint stock_balances_location_organization_fkey
    foreign key (location_id, organization_id)
    references public.locations(id, organization_id)
    on delete restrict,
  constraint stock_balances_product_organization_fkey
    foreign key (product_id, organization_id)
    references public.products(id, organization_id)
    on delete restrict
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  product_id uuid not null,
  movement_type text not null
    check (movement_type in ('opening', 'purchase', 'sale', 'return', 'transfer_in', 'transfer_out', 'adjustment', 'loss', 'damage')),
  quantity_delta numeric(18,3) not null check (quantity_delta <> 0),
  unit_cost numeric(18,2) check (unit_cost is null or unit_cost >= 0),
  reference_type text check (reference_type is null or reference_type in ('sale', 'purchase', 'transfer', 'adjustment', 'manual')),
  reference_id uuid,
  notes text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint stock_movements_quantity_sign_check check (
    (movement_type in ('opening', 'purchase', 'return', 'transfer_in') and quantity_delta > 0)
    or (movement_type in ('sale', 'transfer_out', 'loss', 'damage') and quantity_delta < 0)
    or movement_type = 'adjustment'
  ),
  constraint stock_movements_location_organization_fkey
    foreign key (location_id, organization_id)
    references public.locations(id, organization_id)
    on delete restrict,
  constraint stock_movements_product_organization_fkey
    foreign key (product_id, organization_id)
    references public.products(id, organization_id)
    on delete restrict
);

create index product_categories_org_active_idx
  on public.product_categories(organization_id, is_active);
create unique index product_categories_org_name_uidx
  on public.product_categories(organization_id, lower(name));
create unique index products_org_sku_uidx
  on public.products(organization_id, lower(sku)) where sku is not null;
create unique index products_org_barcode_uidx
  on public.products(organization_id, barcode) where barcode is not null;
create index products_org_category_idx
  on public.products(organization_id, category_id);
create index products_org_active_name_idx
  on public.products(organization_id, is_active, name);
create index customers_org_name_idx
  on public.customers(organization_id, name);
create index suppliers_org_name_idx
  on public.suppliers(organization_id, name);
create index sales_org_location_sold_at_idx
  on public.sales(organization_id, location_id, sold_at desc);
create index sales_org_status_idx
  on public.sales(organization_id, status);
create index sales_org_customer_idx
  on public.sales(organization_id, customer_id);
create index sale_items_org_sale_idx
  on public.sale_items(organization_id, sale_id);
create index sale_items_org_product_idx
  on public.sale_items(organization_id, product_id);
create index sale_payments_org_sale_idx
  on public.sale_payments(organization_id, sale_id);
create index stock_balances_org_location_idx
  on public.stock_balances(organization_id, location_id);
create index stock_movements_org_location_created_idx
  on public.stock_movements(organization_id, location_id, created_at desc);
create index stock_movements_org_product_idx
  on public.stock_movements(organization_id, product_id);

create or replace function private.apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.stock_balances (
    organization_id, location_id, product_id, quantity
  )
  values (
    new.organization_id, new.location_id, new.product_id, new.quantity_delta
  )
  on conflict (organization_id, location_id, product_id)
  do update
    set quantity = public.stock_balances.quantity + excluded.quantity,
        updated_at = now();

  return new;
end;
$function$;

create trigger stock_movements_apply_balance
after insert on public.stock_movements
for each row execute function private.apply_stock_movement();

revoke all on function private.apply_stock_movement() from public, anon, authenticated;

create trigger product_categories_set_updated_at
before update on public.product_categories
for each row execute function private.set_updated_at();
create trigger products_set_updated_at
before update on public.products
for each row execute function private.set_updated_at();
create trigger customers_set_updated_at
before update on public.customers
for each row execute function private.set_updated_at();
create trigger suppliers_set_updated_at
before update on public.suppliers
for each row execute function private.set_updated_at();
create trigger sales_set_updated_at
before update on public.sales
for each row execute function private.set_updated_at();
create trigger sale_items_set_updated_at
before update on public.sale_items
for each row execute function private.set_updated_at();

alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_payments enable row level security;
alter table public.stock_balances enable row level security;
alter table public.stock_movements enable row level security;

create policy product_categories_select on public.product_categories
for select to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.read'));
create policy product_categories_insert on public.product_categories
for insert to authenticated
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.manage'));
create policy product_categories_update on public.product_categories
for update to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.manage'))
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.manage'));

create policy products_select on public.products
for select to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.read'));
create policy products_insert on public.products
for insert to authenticated
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.manage'));
create policy products_update on public.products
for update to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.manage'))
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'catalog.manage'));

create policy customers_select on public.customers
for select to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.read'));
create policy customers_insert on public.customers
for insert to authenticated
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.manage'));
create policy customers_update on public.customers
for update to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.manage'))
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.manage'));

create policy suppliers_select on public.suppliers
for select to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.read'));
create policy suppliers_insert on public.suppliers
for insert to authenticated
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.manage'));
create policy suppliers_update on public.suppliers
for update to authenticated
using (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.manage'))
with check (private.is_org_member(organization_id) and private.has_permission(organization_id, 'crm.manage'));

create policy sales_select on public.sales
for select to authenticated
using (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.read')
);
create policy sales_insert on public.sales
for insert to authenticated
with check (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.manage')
);
create policy sales_update on public.sales
for update to authenticated
using (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.manage')
)
with check (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.manage')
);

create policy sale_items_select on public.sale_items
for select to authenticated
using (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.read')
);
create policy sale_items_insert on public.sale_items
for insert to authenticated
with check (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.manage')
);
create policy sale_items_update on public.sale_items
for update to authenticated
using (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.manage')
)
with check (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.manage')
);

create policy sale_payments_select on public.sale_payments
for select to authenticated
using (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.read')
);
create policy sale_payments_insert on public.sale_payments
for insert to authenticated
with check (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'sales.manage')
);

create policy stock_balances_select on public.stock_balances
for select to authenticated
using (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'inventory.read')
);

create policy stock_movements_select on public.stock_movements
for select to authenticated
using (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'inventory.read')
);
create policy stock_movements_insert on public.stock_movements
for insert to authenticated
with check (
  private.is_org_member(organization_id)
  and private.can_access_location(location_id)
  and private.has_permission(organization_id, 'inventory.manage')
);

grant select, insert, update on public.product_categories to authenticated;
grant select, insert, update on public.products to authenticated;
grant select, insert, update on public.customers to authenticated;
grant select, insert, update on public.suppliers to authenticated;
grant select, insert, update on public.sales to authenticated;
grant select, insert, update on public.sale_items to authenticated;
grant select, insert on public.sale_payments to authenticated;
grant select on public.stock_balances to authenticated;
grant select, insert on public.stock_movements to authenticated;
