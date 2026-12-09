-- Ensure every finance entry uses the organization's configured base currency.
-- This prevents callers from creating mixed-currency amounts that would be
-- incorrectly summed by the current finance summaries.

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
declare
  v_base_currency text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select o.base_currency::text into v_base_currency
  from public.organizations o
  where o.id = p_organization_id;

  if p_category is null or length(trim(p_category)) not between 1 and 80
     or p_description is null or length(trim(p_description)) not between 1 and 500
     or p_amount_minor is null or p_amount_minor <= 0
     or p_currency is null or p_currency !~ '^[A-Z]{3}$'
     or p_currency <> v_base_currency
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
declare
  v_base_currency text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select o.base_currency::text into v_base_currency
  from public.organizations o
  where o.id = p_organization_id;

  if p_category is null or length(trim(p_category)) not between 1 and 80
     or p_description is null or length(trim(p_description)) not between 1 and 500
     or p_amount_minor is null or p_amount_minor <= 0
     or p_currency is null or p_currency !~ '^[A-Z]{3}$'
     or p_currency <> v_base_currency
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

comment on function public.create_expense(uuid,uuid,text,text,bigint,text,date,text,text,text) is
  'Creates an operating expense only in the organization base currency; enforces finance.manage and establishment access.';
comment on function public.create_other_revenue(uuid,uuid,text,text,bigint,text,date,text,text,text) is
  'Creates non-sales income only in the organization base currency; enforces finance.manage and establishment access.';

