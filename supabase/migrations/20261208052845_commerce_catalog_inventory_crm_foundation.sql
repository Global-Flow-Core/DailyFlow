-- DailyFlow Phase 2: commerce foundation.
-- Organization isolation is enforced by RLS; location-scoped data is additionally
-- restricted by private.can_access_location. Stock changes are append-only movements.

create or replace function private.has_permission(p_organization_id uuid, p_permission_code text)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select private.is_org_owner(p_organization_id)
    or exists (
      select 1 from public.organization_members m
      join public.role_permissions rp on rp.role_id = m.role_id
      join public.permissions p on p.id = rp.permission_id
      where m.organization_id = p_organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and p.code = p_permission_code
    );
$function$;
revoke all on function private.has_permission(uuid, text) from public, anon;
grant execute on function private.has_permission(uuid, text) to authenticated;

insert into public.permissions (code, name, description)
values
  ('catalog.read', 'Consulter le catalogue', 'Consulter les catégories et les produits'),
  ('catalog.manage', 'Gérer le catalogue', 'Créer et modifier les catégories et les produits'),
  ('crm.read', 'Consulter les contacts', 'Consulter les clients et les fournisseurs'),
  ('crm.manage', 'Gérer les contacts', 'Créer et modifier les clients et les fournisseurs')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r cross join public.permissions p
where
  (r.code in ('owner', 'admin', 'manager') and p.code in (
    'catalog.read', 'catalog.manage', 'crm.read', 'crm.manage',
    'sales.read', 'sales.manage', 'inventory.read', 'inventory.manage'
  ))
  or (r.code = 'employee' and p.code in (
    'catalog.read', 'crm.read', 'sales.read', 'sales.manage', 'inventory.read'
  ))
  or (r.code = 'viewer' and p.code in (
    'catalog.read', 'crm.read', 'sales.read', 'inventory.read'
  ))
on conflict do nothing;

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  description text,
  parent_id uuid,
  color text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_categories_org_id_id_key unique (organization_id, id),
  constraint product_categories_parent_same_org_fk
    foreign key (organization_id, parent_id)
    references public.product_categories(organization_id, id) on delete restrict
);
create unique index product_categories_org_name_lower_uidx
  on public.product_categories (organization_id, lower(name));
create index product_categories_org_parent_idx
  on public.product_categories (organization_id, parent_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid,
  sku text,
  barcode text,
  name text not null check (length(trim(name)) between 1 and 180),
  description text,
  unit_code text not null default 'unit' check (unit_code ~ '^[a-zA-Z0-9_-]{1,24}$'),
  price_minor bigint not null default 0 check (price_minor >= 0),
  cost_minor bigint check (cost_minor is null or cost_minor >= 0),
  track_inventory boolean not null default true,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_org_id_id_key unique (organization_id, id),
  constraint products_category_same_org_fk
    foreign key (organization_id, category_id)
    references public.product_categories(organization_id, id) on delete restrict
);
create unique index products_org_sku_uidx
  on public.products (organization_id, lower(sku))
  where sku is not null and length(trim(sku)) > 0;
create unique index products_org_barcode_uidx
  on public.products (organization_id, barcode)
  where barcode is not null and length(trim(barcode)) > 0;
create index products_org_name_idx on public.products (organization_id, name);
create index products_org_category_idx on public.products (organization_id, category_id);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_type text not null default 'individual' check (customer_type in ('individual', 'company')),
  name text not null check (length(trim(name)) between 1 and 180),
  company_name text,
  email text,
  phone text,
  tax_number text,
  address_line text,
  city text,
  country_code char(2),
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_org_id_id_key unique (organization_id, id)
);
create index customers_org_name_idx on public.customers (organization_id, name);
create index customers_org_email_idx on public.customers (organization_id, lower(email)) where email is not null;
create index customers_org_phone_idx on public.customers (organization_id, phone) where phone is not null;

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 180),
  contact_name text,
  email text,
  phone text,
  tax_number text,
  address_line text,
  city text,
  country_code char(2),
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint suppliers_org_id_id_key unique (organization_id, id)
);
create index suppliers_org_name_idx on public.suppliers (organization_id, name);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  customer_id uuid,
  sale_number text not null default ('DF-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 12))),
  status text not null default 'draft' check (status in ('draft', 'completed', 'voided', 'refunded')),
  currency char(3) not null,
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  total_minor bigint not null default 0 check (total_minor >= 0),
  paid_minor bigint not null default 0 check (paid_minor >= 0),
  notes text,
  sold_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_org_id_id_key unique (organization_id, id),
  constraint sales_org_location_id_id_key unique (organization_id, location_id, id),
  constraint sales_location_same_org_fk foreign key (organization_id, location_id)
    references public.locations(organization_id, id) on delete restrict,
  constraint sales_customer_same_org_fk foreign key (organization_id, customer_id)
    references public.customers(organization_id, id) on delete restrict,
  constraint sales_paid_not_over_total check (paid_minor <= total_minor)
);
create unique index sales_org_number_uidx on public.sales (organization_id, sale_number);
create index sales_org_location_sold_idx on public.sales (organization_id, location_id, sold_at desc);
create index sales_org_customer_idx on public.sales (organization_id, customer_id) where customer_id is not null;

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  location_id uuid not null,
  sale_id uuid not null,
  product_id uuid,
  product_name_snapshot text not null,
  sku_snapshot text,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  created_at timestamptz not null default now(),
  constraint sale_items_sale_same_org_location_fk foreign key (organization_id, location_id, sale_id)
    references public.sales(organization_id, location_id, id) on delete restrict,
  constraint sale_items_product_same_org_fk foreign key (organization_id, product_id)
    references public.products(organization_id, id) on delete restrict
);
create index sale_items_org_sale_idx on public.sale_items (organization_id, sale_id);
create index sale_items_org_product_idx on public.sale_items (organization_id, product_id) where product_id is not null;

create table public.inventory_levels (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  product_id uuid not null,
  quantity_on_hand numeric(14,3) not null default 0 check (quantity_on_hand >= 0),
  quantity_reserved numeric(14,3) not null default 0 check (quantity_reserved >= 0 and quantity_reserved <= quantity_on_hand),
  updated_at timestamptz not null default now(),
  constraint inventory_levels_org_location_product_uidx unique (organization_id, location_id, product_id),
  constraint inventory_levels_location_same_org_fk foreign key (organization_id, location_id)
    references public.locations(organization_id, id) on delete restrict,
  constraint inventory_levels_product_same_org_fk foreign key (organization_id, product_id)
    references public.products(organization_id, id) on delete restrict
);
create index inventory_levels_org_product_idx on public.inventory_levels (organization_id, product_id);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  product_id uuid not null,
  movement_type text not null check (movement_type in (
    'opening', 'purchase', 'sale', 'adjustment', 'transfer_in', 'transfer_out', 'return'
  )),
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  note text,
  reference_type text,
  reference_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint inventory_movements_location_same_org_fk foreign key (organization_id, location_id)
    references public.locations(organization_id, id) on delete restrict,
  constraint inventory_movements_product_same_org_fk foreign key (organization_id, product_id)
    references public.products(organization_id, id) on delete restrict
);
create index inventory_movements_org_location_created_idx on public.inventory_movements (organization_id, location_id, created_at desc);
create index inventory_movements_org_product_created_idx on public.inventory_movements (organization_id, product_id, created_at desc);

create trigger product_categories_set_updated_at before update on public.product_categories
for each row execute function private.set_updated_at();
create trigger products_set_updated_at before update on public.products
for each row execute function private.set_updated_at();
create trigger customers_set_updated_at before update on public.customers
for each row execute function private.set_updated_at();
create trigger suppliers_set_updated_at before update on public.suppliers
for each row execute function private.set_updated_at();
create trigger sales_set_updated_at before update on public.sales
for each row execute function private.set_updated_at();
create trigger inventory_levels_set_updated_at before update on public.inventory_levels
for each row execute function private.set_updated_at();

alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.inventory_levels enable row level security;
alter table public.inventory_movements enable row level security;

create policy product_categories_select on public.product_categories for select to authenticated
using (private.has_permission(organization_id, 'catalog.read'));
create policy product_categories_insert on public.product_categories for insert to authenticated
with check (private.has_permission(organization_id, 'catalog.manage'));
create policy product_categories_update on public.product_categories for update to authenticated
using (private.has_permission(organization_id, 'catalog.manage'))
with check (private.has_permission(organization_id, 'catalog.manage'));

create policy products_select on public.products for select to authenticated
using (private.has_permission(organization_id, 'catalog.read'));
create policy products_insert on public.products for insert to authenticated
with check (private.has_permission(organization_id, 'catalog.manage'));
create policy products_update on public.products for update to authenticated
using (private.has_permission(organization_id, 'catalog.manage'))
with check (private.has_permission(organization_id, 'catalog.manage'));

create policy customers_select on public.customers for select to authenticated
using (private.has_permission(organization_id, 'crm.read'));
create policy customers_insert on public.customers for insert to authenticated
with check (private.has_permission(organization_id, 'crm.manage'));
create policy customers_update on public.customers for update to authenticated
using (private.has_permission(organization_id, 'crm.manage'))
with check (private.has_permission(organization_id, 'crm.manage'));

create policy suppliers_select on public.suppliers for select to authenticated
using (private.has_permission(organization_id, 'crm.read'));
create policy suppliers_insert on public.suppliers for insert to authenticated
with check (private.has_permission(organization_id, 'crm.manage'));
create policy suppliers_update on public.suppliers for update to authenticated
using (private.has_permission(organization_id, 'crm.manage'))
with check (private.has_permission(organization_id, 'crm.manage'));

create policy sales_select on public.sales for select to authenticated
using (private.has_permission(organization_id, 'sales.read') and private.can_access_location(location_id));
create policy sales_insert on public.sales for insert to authenticated
with check (status = 'draft' and private.has_permission(organization_id, 'sales.manage') and private.can_access_location(location_id));
create policy sales_update on public.sales for update to authenticated
using (status = 'draft' and private.has_permission(organization_id, 'sales.manage') and private.can_access_location(location_id))
with check (private.has_permission(organization_id, 'sales.manage') and private.can_access_location(location_id));

create policy sale_items_select on public.sale_items for select to authenticated
using (private.has_permission(organization_id, 'sales.read') and private.can_access_location(location_id));
create policy sale_items_insert on public.sale_items for insert to authenticated
with check (
  private.has_permission(organization_id, 'sales.manage') and private.can_access_location(location_id)
  and exists (select 1 from public.sales s where s.id = sale_id and s.organization_id = organization_id
    and s.location_id = location_id and s.status = 'draft')
);
create policy sale_items_update on public.sale_items for update to authenticated
using (
  private.has_permission(organization_id, 'sales.manage') and private.can_access_location(location_id)
  and exists (select 1 from public.sales s where s.id = sale_id and s.organization_id = organization_id
    and s.location_id = location_id and s.status = 'draft')
)
with check (
  private.has_permission(organization_id, 'sales.manage') and private.can_access_location(location_id)
  and exists (select 1 from public.sales s where s.id = sale_id and s.organization_id = organization_id
    and s.location_id = location_id and s.status = 'draft')
);
create policy sale_items_delete on public.sale_items for delete to authenticated
using (
  private.has_permission(organization_id, 'sales.manage') and private.can_access_location(location_id)
  and exists (select 1 from public.sales s where s.id = sale_id and s.organization_id = organization_id
    and s.location_id = location_id and s.status = 'draft')
);

create policy inventory_levels_select on public.inventory_levels for select to authenticated
using (private.has_permission(organization_id, 'inventory.read') and private.can_access_location(location_id));
create policy inventory_movements_select on public.inventory_movements for select to authenticated
using (private.has_permission(organization_id, 'inventory.read') and private.can_access_location(location_id));

revoke all on public.product_categories, public.products, public.customers, public.suppliers,
  public.sales, public.sale_items, public.inventory_levels, public.inventory_movements
from authenticated, anon, public;
grant select, insert, update on public.product_categories, public.products, public.customers, public.suppliers to authenticated;
grant select, insert, update on public.sales to authenticated;
grant select, insert, update, delete on public.sale_items to authenticated;
grant select on public.inventory_levels, public.inventory_movements to authenticated;

create or replace function public.record_inventory_movement(
  p_organization_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_movement_type text,
  p_quantity_delta numeric,
  p_note text default null,
  p_reference_type text default null,
  p_reference_id uuid default null
)
returns table (movement_id uuid, quantity_on_hand numeric)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_quantity numeric(14,3);
  v_movement_id uuid;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_quantity_delta is null or p_quantity_delta = 0 then
    raise exception 'invalid_quantity_delta' using errcode = '22023';
  end if;
  if p_movement_type not in ('opening', 'purchase', 'sale', 'adjustment', 'transfer_in', 'transfer_out', 'return') then
    raise exception 'invalid_movement_type' using errcode = '22023';
  end if;
  if p_movement_type in ('opening', 'purchase', 'transfer_in', 'return') and p_quantity_delta <= 0 then
    raise exception 'movement_quantity_must_be_positive' using errcode = '22023';
  end if;
  if p_movement_type in ('sale', 'transfer_out') and p_quantity_delta >= 0 then
    raise exception 'movement_quantity_must_be_negative' using errcode = '22023';
  end if;
  if not private.has_permission(p_organization_id, 'inventory.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;
  if not exists (select 1 from public.products p where p.id = p_product_id
    and p.organization_id = p_organization_id and p.is_active = true and p.track_inventory = true) then
    raise exception 'inventory_product_not_found' using errcode = '22023';
  end if;
  if not exists (select 1 from public.locations l where l.id = p_location_id
    and l.organization_id = p_organization_id and l.is_active = true) then
    raise exception 'inventory_location_not_found' using errcode = '22023';
  end if;
  if not exists (select 1 from public.inventory_levels il where il.organization_id = p_organization_id
    and il.location_id = p_location_id and il.product_id = p_product_id) and p_quantity_delta < 0 then
    raise exception 'insufficient_stock' using errcode = '22023';
  end if;

  insert into public.inventory_levels (organization_id, location_id, product_id, quantity_on_hand, quantity_reserved)
  values (p_organization_id, p_location_id, p_product_id, p_quantity_delta, 0)
  on conflict (organization_id, location_id, product_id)
  do update set quantity_on_hand = public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand,
    updated_at = now()
  where public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand >= public.inventory_levels.quantity_reserved
  returning public.inventory_levels.quantity_on_hand into v_quantity;
  if not found then
    raise exception 'insufficient_stock_or_reserved_quantity' using errcode = '22023';
  end if;

  insert into public.inventory_movements (organization_id, location_id, product_id, movement_type,
    quantity_delta, note, reference_type, reference_id, created_by)
  values (p_organization_id, p_location_id, p_product_id, p_movement_type, p_quantity_delta,
    nullif(trim(coalesce(p_note, '')), ''), nullif(trim(coalesce(p_reference_type, '')), ''),
    p_reference_id, v_user_id)
  returning id into v_movement_id;

  return query select v_movement_id, v_quantity;
end;
$function$;

revoke all on function public.record_inventory_movement(uuid, uuid, uuid, text, numeric, text, text, uuid) from public, anon;
grant execute on function public.record_inventory_movement(uuid, uuid, uuid, text, numeric, text, text, uuid) to authenticated;
