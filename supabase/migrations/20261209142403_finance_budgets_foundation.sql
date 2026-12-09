-- DailyFlow Phase 3C: budgets and finance query indexes.
-- Budgets are scoped to an organization and one establishment. Actual spend is
-- calculated from expenses at read time; budget targets are never treated as cash.

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  category text not null check (length(trim(category)) between 1 and 80),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  period_start date not null,
  period_end date not null,
  notes text check (notes is null or length(trim(notes)) <= 500),
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budgets_org_id_id_key unique (organization_id,id),
  constraint budgets_valid_period check (period_end >= period_start),
  constraint budgets_location_same_org_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict
);

create index budgets_org_location_period_idx
  on public.budgets(organization_id,location_id,period_start,period_end);
create index budgets_org_location_category_idx
  on public.budgets(organization_id,location_id,lower(category));
create index budgets_created_by_idx on public.budgets(created_by);
create index expenses_created_by_idx on public.expenses(created_by);
create index other_revenues_created_by_idx on public.other_revenues(created_by);
create index sale_payments_created_by_idx on public.sale_payments(created_by);

alter table public.budgets enable row level security;

create policy budgets_select on public.budgets
  for select to authenticated
  using (private.has_permission(organization_id,'finance.read')
    and private.can_access_location(location_id));

revoke all on public.budgets from public, anon, authenticated;
grant select on public.budgets to authenticated;

create or replace function public.create_budget(
  p_organization_id uuid,
  p_location_id uuid,
  p_category text,
  p_amount_minor bigint,
  p_currency text,
  p_period_start date,
  p_period_end date,
  p_notes text default null
)
returns table(budget_id uuid)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_base_currency text;
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select o.base_currency::text into v_base_currency
  from public.organizations o where o.id = p_organization_id;

  if p_category is null or length(trim(p_category)) not between 1 and 80
     or p_amount_minor is null or p_amount_minor <= 0
     or p_currency is null or p_currency !~ '^[A-Z]{3}$'
     or p_currency <> v_base_currency
     or p_period_start is null or p_period_end is null
     or p_period_end < p_period_start
     or p_period_end - p_period_start > 366
     or (p_notes is not null and length(trim(p_notes)) > 500) then
    raise exception 'invalid_budget' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.locations l
    where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active
  ) then
    raise exception 'location_not_available' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_organization_id::text || ':' || p_location_id::text || ':' || lower(trim(p_category)),0)
  );

  if exists (
    select 1 from public.budgets b
    where b.organization_id=p_organization_id
      and b.location_id=p_location_id
      and lower(b.category)=lower(trim(p_category))
      and b.status='active'
      and daterange(b.period_start,b.period_end,'[]')
          && daterange(p_period_start,p_period_end,'[]')
  ) then
    raise exception 'overlapping_budget' using errcode = '23505';
  end if;

  insert into public.budgets(
    organization_id,location_id,category,amount_minor,currency,
    period_start,period_end,notes,created_by
  )
  values(
    p_organization_id,p_location_id,trim(p_category),p_amount_minor,p_currency,
    p_period_start,p_period_end,nullif(trim(coalesce(p_notes,'')),''),(select auth.uid())
  )
  returning id into v_id;

  return query select v_id;
end;
$function$;

revoke all on function public.create_budget(uuid,uuid,text,bigint,text,date,date,text) from public,anon;
grant execute on function public.create_budget(uuid,uuid,text,bigint,text,date,date,text) to authenticated,service_role;

comment on table public.budgets is
  'Budget targets by establishment, category and date range. Actual spending is derived from expenses and is not cash balance.';
comment on function public.create_budget(uuid,uuid,text,bigint,text,date,date,text) is
  'Creates a non-overlapping budget target in the organization base currency after finance.manage and establishment access checks.';
