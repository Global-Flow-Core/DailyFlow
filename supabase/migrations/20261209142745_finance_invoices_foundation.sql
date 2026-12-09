-- DailyFlow Phase 3D-1: customer invoices and receivables.
-- POS sales revenue remains sourced from sales/sale_payments; invoices are not
-- counted as sales revenue and invoice receipts stay in a separate ledger.

create table public.document_counters (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  document_type text not null check (document_type in ('invoice','quote')),
  document_year integer not null check (document_year between 2000 and 2200),
  last_number bigint not null check (last_number > 0),
  primary key (organization_id,location_id,document_type,document_year),
  constraint document_counters_location_same_org_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict
);
alter table public.document_counters enable row level security;
revoke all on public.document_counters from public,anon,authenticated;

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  customer_id uuid,
  invoice_number text not null,
  status text not null default 'sent' check (status in ('sent','partially_paid','paid','cancelled')),
  issue_date date not null,
  due_date date not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  total_minor bigint not null check (total_minor > 0),
  paid_minor bigint not null default 0 check (paid_minor >= 0),
  notes text check (notes is null or length(trim(notes)) <= 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_org_id_id_key unique (organization_id,id),
  constraint invoices_org_location_id_key unique (organization_id,location_id,id),
  constraint invoices_org_number_key unique (organization_id,invoice_number),
  constraint invoices_due_after_issue check (due_date >= issue_date),
  constraint invoices_amounts_consistent check (
    total_minor = subtotal_minor - discount_minor + tax_minor
    and discount_minor <= subtotal_minor
    and paid_minor <= total_minor
  ),
  constraint invoices_location_same_org_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict,
  constraint invoices_customer_same_org_fk foreign key (organization_id,customer_id)
    references public.customers(organization_id,id) on delete restrict
);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  location_id uuid not null,
  invoice_id uuid not null,
  description text not null check (length(trim(description)) between 1 and 250),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_rate_bps integer not null default 0 check (tax_rate_bps between 0 and 10000),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  created_at timestamptz not null default now(),
  constraint invoice_items_invoice_same_location_fk foreign key (organization_id,location_id,invoice_id)
    references public.invoices(organization_id,location_id,id) on delete cascade,
  constraint invoice_items_discount_valid check (discount_minor <= round(quantity * unit_price_minor))
);

create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  location_id uuid not null,
  invoice_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  payment_method text not null check (payment_method in ('cash','mobile_money','bank_transfer','card','other')),
  reference text check (reference is null or length(reference) <= 160),
  received_at date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint invoice_payments_invoice_same_location_fk foreign key (organization_id,location_id,invoice_id)
    references public.invoices(organization_id,location_id,id) on delete restrict
);

create index invoices_org_location_date_idx on public.invoices(organization_id,location_id,issue_date desc);
create index invoices_org_location_due_idx on public.invoices(organization_id,location_id,due_date);
create index invoices_customer_idx on public.invoices(organization_id,customer_id);
create index invoices_created_by_idx on public.invoices(created_by);
create index invoice_items_invoice_idx on public.invoice_items(organization_id,location_id,invoice_id);
create index invoice_payments_invoice_idx on public.invoice_payments(organization_id,location_id,invoice_id,received_at desc);
create index invoice_payments_created_by_idx on public.invoice_payments(created_by);

alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.invoice_payments enable row level security;

create policy invoices_select on public.invoices for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));
create policy invoice_items_select on public.invoice_items for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));
create policy invoice_payments_select on public.invoice_payments for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));

revoke all on public.invoices,public.invoice_items,public.invoice_payments from public,anon,authenticated;
grant select on public.invoices,public.invoice_items,public.invoice_payments to authenticated;

create or replace function public.create_invoice(
  p_organization_id uuid,
  p_location_id uuid,
  p_customer_id uuid,
  p_issue_date date,
  p_due_date date,
  p_items jsonb,
  p_notes text default null
)
returns table(invoice_id uuid, invoice_number text, total_minor bigint)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_currency text;
  v_location_code text;
  v_year integer;
  v_sequence bigint;
  v_invoice_id uuid;
  v_invoice_number text;
  v_item jsonb;
  v_description text;
  v_quantity numeric;
  v_unit_price bigint;
  v_discount bigint;
  v_tax_rate integer;
  v_gross bigint;
  v_tax bigint;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_total_discount bigint := 0;
  v_total_tax bigint := 0;
  v_total bigint := 0;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  select o.base_currency::text into v_currency from public.organizations o where o.id=p_organization_id;
  select l.code into v_location_code from public.locations l
    where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active;
  if v_location_code is null then raise exception 'location_not_available' using errcode='22023'; end if;
  if p_issue_date is null or p_due_date is null or p_due_date < p_issue_date
     or (p_notes is not null and length(trim(p_notes)) > 1000) then
    raise exception 'invalid_invoice' using errcode='22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid_invoice_items' using errcode='22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'invalid_invoice_items' using errcode='22023';
  end if;
  if p_customer_id is not null and not exists (
    select 1 from public.customers c where c.id=p_customer_id and c.organization_id=p_organization_id and c.is_active
  ) then raise exception 'invalid_customer' using errcode='22023'; end if;

  begin
    for v_item in select value from jsonb_array_elements(p_items) loop
      v_description := trim(coalesce(v_item->>'description',''));
      v_quantity := (v_item->>'quantity')::numeric;
      v_unit_price := (v_item->>'unit_price_minor')::bigint;
      v_discount := coalesce((v_item->>'discount_minor')::bigint,0);
      v_tax_rate := coalesce((v_item->>'tax_rate_bps')::integer,0);
      if length(v_description) not between 1 and 250 or v_quantity <= 0 or v_quantity > 1000000
         or round(v_quantity,3) <> v_quantity or v_unit_price < 0
         or v_discount < 0 or v_tax_rate not between 0 and 10000 then
        raise exception 'invalid_item';
      end if;
      v_gross := round(v_quantity * v_unit_price)::bigint;
      if v_discount > v_gross then raise exception 'invalid_discount'; end if;
      v_tax := round(((v_gross-v_discount)::numeric * v_tax_rate)/10000)::bigint;
      v_line_total := v_gross-v_discount+v_tax;
      v_subtotal := v_subtotal+v_gross;
      v_total_discount := v_total_discount+v_discount;
      v_total_tax := v_total_tax+v_tax;
      v_total := v_total+v_line_total;
    end loop;
  exception when others then
    raise exception 'invalid_invoice_items' using errcode='22023';
  end;
  if v_total <= 0 then raise exception 'invoice_total_must_be_positive' using errcode='22023'; end if;

  v_year := extract(year from p_issue_date)::integer;
  insert into public.document_counters(organization_id,location_id,document_type,document_year,last_number)
  values(p_organization_id,p_location_id,'invoice',v_year,1)
  on conflict (organization_id,location_id,document_type,document_year)
  do update set last_number=public.document_counters.last_number+1
  returning last_number into v_sequence;
  v_invoice_number := 'INV-'||upper(v_location_code)||'-'||v_year::text||'-'||lpad(v_sequence::text,6,'0');

  insert into public.invoices(organization_id,location_id,customer_id,invoice_number,status,issue_date,due_date,currency,subtotal_minor,discount_minor,tax_minor,total_minor,notes,created_by)
  values(p_organization_id,p_location_id,p_customer_id,v_invoice_number,'sent',p_issue_date,p_due_date,v_currency,v_subtotal,v_total_discount,v_total_tax,v_total,nullif(trim(coalesce(p_notes,'')),''),(select auth.uid()))
  returning id into v_invoice_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_description := trim(v_item->>'description');
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unit_price_minor')::bigint;
    v_discount := coalesce((v_item->>'discount_minor')::bigint,0);
    v_tax_rate := coalesce((v_item->>'tax_rate_bps')::integer,0);
    v_gross := round(v_quantity*v_unit_price)::bigint;
    v_tax := round(((v_gross-v_discount)::numeric*v_tax_rate)/10000)::bigint;
    v_line_total := v_gross-v_discount+v_tax;
    insert into public.invoice_items(organization_id,location_id,invoice_id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor)
    values(p_organization_id,p_location_id,v_invoice_id,v_description,v_quantity,v_unit_price,v_discount,v_tax_rate,v_tax,v_line_total);
  end loop;

  return query select v_invoice_id,v_invoice_number,v_total;
end;
$function$;

create or replace function public.record_invoice_payment(
  p_organization_id uuid,
  p_location_id uuid,
  p_invoice_id uuid,
  p_amount_minor bigint,
  p_currency text,
  p_payment_method text,
  p_reference text default null,
  p_received_at date default current_date
)
returns table(invoice_id uuid, paid_minor bigint, invoice_status text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_new_paid bigint;
  v_new_status text;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 or p_currency is null
     or p_currency !~ '^[A-Z]{3}$' or p_payment_method is null
     or p_payment_method not in ('cash','mobile_money','bank_transfer','card','other')
     or p_received_at is null or (p_reference is not null and length(p_reference)>160) then
    raise exception 'invalid_invoice_payment' using errcode='22023';
  end if;
  select * into v_invoice from public.invoices i
  where i.id=p_invoice_id and i.organization_id=p_organization_id and i.location_id=p_location_id
  for update;
  if not found or v_invoice.status='cancelled' then raise exception 'invoice_not_payable' using errcode='22023'; end if;
  if p_currency <> v_invoice.currency or p_amount_minor > v_invoice.total_minor-v_invoice.paid_minor then
    raise exception 'invalid_invoice_payment_amount' using errcode='22023';
  end if;
  v_new_paid := v_invoice.paid_minor+p_amount_minor;
  v_new_status := case when v_new_paid=v_invoice.total_minor then 'paid' else 'partially_paid' end;
  insert into public.invoice_payments(organization_id,location_id,invoice_id,amount_minor,currency,payment_method,reference,received_at,created_by)
  values(p_organization_id,p_location_id,p_invoice_id,p_amount_minor,p_currency,p_payment_method,nullif(trim(coalesce(p_reference,'')),''),p_received_at,(select auth.uid()));
  update public.invoices set paid_minor=v_new_paid,status=v_new_status,updated_at=now()
  where id=p_invoice_id and organization_id=p_organization_id and location_id=p_location_id;
  return query select p_invoice_id,v_new_paid,v_new_status;
end;
$function$;

revoke all on function public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text) from public,anon;
revoke all on function public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date) from public,anon;
grant execute on function public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text) to authenticated,service_role;
grant execute on function public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date) to authenticated,service_role;

comment on table public.invoices is 'Customer invoices and receivables. Not counted as POS sales revenue; receipts are stored in invoice_payments.';

