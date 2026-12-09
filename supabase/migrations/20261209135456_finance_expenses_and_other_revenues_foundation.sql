-- Applied to Supabase as migration 20261209135456.
-- DailyFlow Phase 3A: secure finance entries foundation.
-- Sales receipts remain in sale_payments; these tables store operating expenses
-- and non-sales income only, avoiding double-counting sales revenue.

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  category text not null check (length(trim(category)) between 1 and 80),
  description text not null check (length(trim(description)) between 1 and 500),
  vendor text check (vendor is null or length(trim(vendor)) <= 180),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  expense_date date not null default current_date,
  payment_method text not null check (payment_method in ('cash','mobile_money','bank_transfer','card','other')),
  reference text check (reference is null or length(reference) <= 160),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint expenses_org_id_id_key unique (organization_id,id),
  constraint expenses_location_same_org_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict
);
create index expenses_org_location_date_idx on public.expenses(organization_id,location_id,expense_date desc);
create index expenses_org_category_idx on public.expenses(organization_id,category);

create table public.other_revenues (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  category text not null check (length(trim(category)) between 1 and 80),
  description text not null check (length(trim(description)) between 1 and 500),
  source text check (source is null or length(trim(source)) <= 180),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  revenue_date date not null default current_date,
  payment_method text not null check (payment_method in ('cash','mobile_money','bank_transfer','card','other')),
  reference text check (reference is null or length(reference) <= 160),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint other_revenues_org_id_id_key unique (organization_id,id),
  constraint other_revenues_location_same_org_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict
);
create index other_revenues_org_location_date_idx on public.other_revenues(organization_id,location_id,revenue_date desc);
create index other_revenues_org_category_idx on public.other_revenues(organization_id,category);

alter table public.expenses enable row level security;
alter table public.other_revenues enable row level security;

create policy expenses_select on public.expenses
  for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));
create policy other_revenues_select on public.other_revenues
  for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));

revoke all on public.expenses, public.other_revenues from public, anon, authenticated;
grant select on public.expenses, public.other_revenues to authenticated;

create or replace function public.create_expense(
  p_organization_id uuid,
  p_location_id uuid,
  p_category text,
  p_description text,
  p_amount_minor bigint,
  p_currency text,
  p_expense_date date default current_date,
  p_payment_method text default 'cash',
  p_vendor text default null,
  p_reference text default null
)
returns table(entry_id uuid, amount_minor bigint)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_category is null or length(trim(p_category)) not between 1 and 80
     or p_description is null or length(trim(p_description)) not between 1 and 500
     or p_amount_minor is null or p_amount_minor <= 0
     or p_currency is null or p_currency !~ '^[A-Z]{3}$'
     or p_expense_date is null
     or p_payment_method is null or p_payment_method not in ('cash','mobile_money','bank_transfer','card','other')
     or (p_vendor is not null and length(trim(p_vendor)) > 180)
     or (p_reference is not null and length(p_reference) > 160) then
    raise exception 'invalid_expense' using errcode = '22023';
  end if;
  if not exists (select 1 from public.locations l where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active) then
    raise exception 'location_not_available' using errcode = '22023';
  end if;
  return query
    insert into public.expenses(organization_id,location_id,category,description,amount_minor,currency,expense_date,payment_method,vendor,reference,created_by)
    values(p_organization_id,p_location_id,trim(p_category),trim(p_description),p_amount_minor,p_currency,p_expense_date,p_payment_method,nullif(trim(coalesce(p_vendor,'')),''),nullif(trim(coalesce(p_reference,'')),''),(select auth.uid()))
    returning id, expenses.amount_minor;
end;
$function$;

create or replace function public.create_other_revenue(
  p_organization_id uuid,
  p_location_id uuid,
  p_category text,
  p_description text,
  p_amount_minor bigint,
  p_currency text,
  p_revenue_date date default current_date,
  p_payment_method text default 'cash',
  p_source text default null,
  p_reference text default null
)
returns table(entry_id uuid, amount_minor bigint)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_category is null or length(trim(p_category)) not between 1 and 80
     or p_description is null or length(trim(p_description)) not between 1 and 500
     or p_amount_minor is null or p_amount_minor <= 0
     or p_currency is null or p_currency !~ '^[A-Z]{3}$'
     or p_revenue_date is null
     or p_payment_method is null or p_payment_method not in ('cash','mobile_money','bank_transfer','card','other')
     or (p_source is not null and length(trim(p_source)) > 180)
     or (p_reference is not null and length(p_reference) > 160) then
    raise exception 'invalid_revenue' using errcode = '22023';
  end if;
  if not exists (select 1 from public.locations l where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active) then
    raise exception 'location_not_available' using errcode = '22023';
  end if;
  return query
    insert into public.other_revenues(organization_id,location_id,category,description,amount_minor,currency,revenue_date,payment_method,source,reference,created_by)
    values(p_organization_id,p_location_id,trim(p_category),trim(p_description),p_amount_minor,p_currency,p_revenue_date,p_payment_method,nullif(trim(coalesce(p_source,'')),''),nullif(trim(coalesce(p_reference,'')),''),(select auth.uid()))
    returning id, other_revenues.amount_minor;
end;
$function$;

revoke all on function public.create_expense(uuid,uuid,text,text,bigint,text,date,text,text,text) from public,anon;
revoke all on function public.create_other_revenue(uuid,uuid,text,text,bigint,text,date,text,text,text) from public,anon;
grant execute on function public.create_expense(uuid,uuid,text,text,bigint,text,date,text,text,text) to authenticated,service_role;
grant execute on function public.create_other_revenue(uuid,uuid,text,text,bigint,text,date,text,text,text) to authenticated,service_role;

comment on table public.expenses is 'Operating expenses recorded per organization and establishment; all amounts are stored in currency minor units.';
comment on table public.other_revenues is 'Non-sales income recorded per organization and establishment. Sales revenue remains derived from sales and sale_payments.';
