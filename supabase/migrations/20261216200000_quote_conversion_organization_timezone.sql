-- Quote conversion must use the same organization-local business date as quote expiry.
create or replace function private.convert_quote_to_invoice_internal(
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
  v_timezone text;
  v_today date;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;

  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  select case
    when exists (
      select 1 from pg_catalog.pg_timezone_names z where z.name=o.timezone
    ) then o.timezone
    else 'Africa/Abidjan'
  end
  into v_timezone
  from public.organizations o
  where o.id=p_organization_id;

  if v_timezone is null then
    raise exception 'organization_not_found' using errcode='22023';
  end if;

  v_today := timezone(v_timezone, now())::date;

  select * into v_quote
  from public.quotes q
  where q.id=p_quote_id
    and q.organization_id=p_organization_id
    and q.location_id=p_location_id
  for update;

  if not found or v_quote.status <> 'accepted'
     or v_quote.converted_invoice_id is not null
     or v_quote.valid_until < v_today then
    raise exception 'quote_not_convertible' using errcode='22023';
  end if;

  if p_due_date is null or p_due_date < v_today then
    raise exception 'invalid_invoice_due_date' using errcode='22023';
  end if;

  select l.code into v_location_code
  from public.locations l
  where l.id=p_location_id
    and l.organization_id=p_organization_id
    and l.is_active;

  if v_location_code is null then
    raise exception 'location_not_available' using errcode='22023';
  end if;

  v_year := extract(year from v_today)::integer;

  insert into private.document_counters(
    organization_id,location_id,document_type,document_year,last_number
  )
  values(p_organization_id,p_location_id,'invoice',v_year,1)
  on conflict (organization_id,location_id,document_type,document_year)
  do update set last_number=private.document_counters.last_number+1
  returning last_number into v_sequence;

  v_invoice_number := 'INV-'||upper(v_location_code)||'-'||v_year::text||'-'||lpad(v_sequence::text,6,'0');

  insert into public.invoices(
    organization_id,location_id,customer_id,invoice_number,status,issue_date,due_date,
    currency,subtotal_minor,discount_minor,tax_minor,total_minor,notes,created_by
  )
  values(
    p_organization_id,p_location_id,v_quote.customer_id,v_invoice_number,'sent',
    v_today,p_due_date,v_quote.currency,v_quote.subtotal_minor,v_quote.discount_minor,
    v_quote.tax_minor,v_quote.total_minor,v_quote.notes,(select auth.uid())
  )
  returning id into v_invoice_id;

  insert into public.invoice_items(
    organization_id,location_id,invoice_id,description,quantity,unit_price_minor,
    discount_minor,tax_rate_bps,tax_minor,line_total_minor
  )
  select organization_id,location_id,v_invoice_id,description,quantity,unit_price_minor,
         discount_minor,tax_rate_bps,tax_minor,line_total_minor
  from public.quote_items
  where organization_id=p_organization_id
    and location_id=p_location_id
    and quote_id=p_quote_id;

  update public.quotes
  set status='converted',converted_invoice_id=v_invoice_id,updated_at=now()
  where id=p_quote_id
    and organization_id=p_organization_id
    and location_id=p_location_id;

  return query select v_invoice_id,v_invoice_number;
end;
$function$;

revoke all on function private.convert_quote_to_invoice_internal(uuid,uuid,uuid,date) from public,anon;
grant execute on function private.convert_quote_to_invoice_internal(uuid,uuid,uuid,date) to authenticated,service_role;
