-- DailyFlow Phase 3D-2: quotations and atomic conversion to invoices.
-- Quotations are not revenue. Conversion copies the accepted quotation into
-- an invoice within one database transaction.

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  customer_id uuid,
  quote_number text not null,
  status text not null default 'sent' check (status in ('sent','accepted','rejected','cancelled','converted')),
  issue_date date not null,
  valid_until date not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  total_minor bigint not null check (total_minor > 0),
  notes text check (notes is null or length(trim(notes)) <= 1000),
  converted_invoice_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quotes_org_id_id_key unique (organization_id,id),
  constraint quotes_org_location_id_key unique (organization_id,location_id,id),
  constraint quotes_org_number_key unique (organization_id,quote_number),
  constraint quotes_valid_after_issue check (valid_until >= issue_date),
  constraint quotes_amounts_consistent check (
    total_minor = subtotal_minor - discount_minor + tax_minor
    and discount_minor <= subtotal_minor
  ),
  constraint quotes_location_same_org_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict,
  constraint quotes_customer_same_org_fk foreign key (organization_id,customer_id)
    references public.customers(organization_id,id) on delete restrict,
  constraint quotes_converted_invoice_same_org_fk foreign key (organization_id,converted_invoice_id)
    references public.invoices(organization_id,id) on delete restrict
);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  location_id uuid not null,
  quote_id uuid not null,
  description text not null check (length(trim(description)) between 1 and 250),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_rate_bps integer not null default 0 check (tax_rate_bps between 0 and 10000),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  created_at timestamptz not null default now(),
  constraint quote_items_quote_same_location_fk foreign key (organization_id,location_id,quote_id)
    references public.quotes(organization_id,location_id,id) on delete cascade,
  constraint quote_items_discount_valid check (discount_minor <= round(quantity * unit_price_minor))
);

create index quotes_org_location_date_idx on public.quotes(organization_id,location_id,issue_date desc);
create index quotes_customer_idx on public.quotes(organization_id,customer_id);
create index quotes_created_by_idx on public.quotes(created_by);
create index quote_items_quote_idx on public.quote_items(organization_id,location_id,quote_id);

alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;

create policy quotes_select on public.quotes for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));
create policy quote_items_select on public.quote_items for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));

revoke all on public.quotes,public.quote_items from public,anon,authenticated;
grant select on public.quotes,public.quote_items to authenticated;

create or replace function public.create_quote(
  p_organization_id uuid,
  p_location_id uuid,
  p_customer_id uuid,
  p_issue_date date,
  p_valid_until date,
  p_items jsonb,
  p_notes text default null
)
returns table(quote_id uuid, quote_number text, total_minor bigint)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_currency text;
  v_location_code text;
  v_year integer;
  v_sequence bigint;
  v_quote_id uuid;
  v_quote_number text;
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
  if p_issue_date is null or p_valid_until is null or p_valid_until < p_issue_date
     or (p_notes is not null and length(trim(p_notes)) > 1000) then
    raise exception 'invalid_quote' using errcode='22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid_quote_items' using errcode='22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'invalid_quote_items' using errcode='22023';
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
    raise exception 'invalid_quote_items' using errcode='22023';
  end;
  if v_total <= 0 then raise exception 'quote_total_must_be_positive' using errcode='22023'; end if;

  v_year := extract(year from p_issue_date)::integer;
  insert into public.document_counters(organization_id,location_id,document_type,document_year,last_number)
  values(p_organization_id,p_location_id,'quote',v_year,1)
  on conflict (organization_id,location_id,document_type,document_year)
  do update set last_number=public.document_counters.last_number+1
  returning last_number into v_sequence;
  v_quote_number := 'QUO-'||upper(v_location_code)||'-'||v_year::text||'-'||lpad(v_sequence::text,6,'0');

  insert into public.quotes(organization_id,location_id,customer_id,quote_number,status,issue_date,valid_until,currency,subtotal_minor,discount_minor,tax_minor,total_minor,notes,created_by)
  values(p_organization_id,p_location_id,p_customer_id,v_quote_number,'sent',p_issue_date,p_valid_until,v_currency,v_subtotal,v_total_discount,v_total_tax,v_total,nullif(trim(coalesce(p_notes,'')),''),(select auth.uid()))
  returning id into v_quote_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_description := trim(v_item->>'description');
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unit_price_minor')::bigint;
    v_discount := coalesce((v_item->>'discount_minor')::bigint,0);
    v_tax_rate := coalesce((v_item->>'tax_rate_bps')::integer,0);
    v_gross := round(v_quantity*v_unit_price)::bigint;
    v_tax := round(((v_gross-v_discount)::numeric*v_tax_rate)/10000)::bigint;
    v_line_total := v_gross-v_discount+v_tax;
    insert into public.quote_items(organization_id,location_id,quote_id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor)
    values(p_organization_id,p_location_id,v_quote_id,v_description,v_quantity,v_unit_price,v_discount,v_tax_rate,v_tax,v_line_total);
  end loop;

  return query select v_quote_id,v_quote_number,v_total;
end;
$function$;

create or replace function public.update_quote_status(
  p_organization_id uuid,
  p_location_id uuid,
  p_quote_id uuid,
  p_new_status text
)
returns table(result_quote_id uuid, new_status text)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_new_status not in ('accepted','rejected','cancelled') then
    raise exception 'invalid_quote_status' using errcode='22023';
  end if;
  update public.quotes q set status=p_new_status,updated_at=now()
  where q.id=p_quote_id and q.organization_id=p_organization_id and q.location_id=p_location_id and q.status='sent';
  if not found then raise exception 'quote_not_updatable' using errcode='22023'; end if;
  return query select p_quote_id,p_new_status;
end;
$function$;

create or replace function public.convert_quote_to_invoice(
  p_organization_id uuid,
  p_location_id uuid,
  p_quote_id uuid,
  p_due_date date
)
returns table(invoice_id uuid, invoice_number text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_quote public.quotes%rowtype;
  v_location_code text;
  v_sequence bigint;
  v_year integer;
  v_invoice_id uuid;
  v_invoice_number text;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  select * into v_quote from public.quotes q
  where q.id=p_quote_id and q.organization_id=p_organization_id and q.location_id=p_location_id
  for update;
  if not found or v_quote.status <> 'accepted' or v_quote.converted_invoice_id is not null
     or v_quote.valid_until < current_date then
    raise exception 'quote_not_convertible' using errcode='22023';
  end if;
  if p_due_date is null or p_due_date < current_date then raise exception 'invalid_invoice_due_date' using errcode='22023'; end if;
  select l.code into v_location_code from public.locations l
    where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active;
  if v_location_code is null then raise exception 'location_not_available' using errcode='22023'; end if;
  v_year := extract(year from current_date)::integer;
  insert into public.document_counters(organization_id,location_id,document_type,document_year,last_number)
  values(p_organization_id,p_location_id,'invoice',v_year,1)
  on conflict (organization_id,location_id,document_type,document_year)
  do update set last_number=public.document_counters.last_number+1
  returning last_number into v_sequence;
  v_invoice_number := 'INV-'||upper(v_location_code)||'-'||v_year::text||'-'||lpad(v_sequence::text,6,'0');

  insert into public.invoices(organization_id,location_id,customer_id,invoice_number,status,issue_date,due_date,currency,subtotal_minor,discount_minor,tax_minor,total_minor,notes,created_by)
  values(p_organization_id,p_location_id,v_quote.customer_id,v_invoice_number,'sent',current_date,p_due_date,v_quote.currency,v_quote.subtotal_minor,v_quote.discount_minor,v_quote.tax_minor,v_quote.total_minor,v_quote.notes,(select auth.uid()))
  returning id into v_invoice_id;

  insert into public.invoice_items(organization_id,location_id,invoice_id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor)
  select organization_id,location_id,v_invoice_id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor
  from public.quote_items where organization_id=p_organization_id and location_id=p_location_id and quote_id=p_quote_id;

  update public.quotes set status='converted',converted_invoice_id=v_invoice_id,updated_at=now()
  where id=p_quote_id and organization_id=p_organization_id and location_id=p_location_id;
  return query select v_invoice_id,v_invoice_number;
end;
$function$;

revoke all on function public.create_quote(uuid,uuid,uuid,date,date,jsonb,text) from public,anon;
revoke all on function public.update_quote_status(uuid,uuid,uuid,text) from public,anon;
revoke all on function public.convert_quote_to_invoice(uuid,uuid,uuid,date) from public,anon;
grant execute on function public.create_quote(uuid,uuid,uuid,date,date,jsonb,text) to authenticated,service_role;
grant execute on function public.update_quote_status(uuid,uuid,uuid,text) to authenticated,service_role;
grant execute on function public.convert_quote_to_invoice(uuid,uuid,uuid,date) to authenticated,service_role;

comment on table public.quotes is 'Customer quotations. Accepted quotations can be converted atomically into invoices.';

