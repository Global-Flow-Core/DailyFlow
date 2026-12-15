-- Prevent accounting adjustments from being dated before the documents they adjust.
create or replace function private.create_invoice_credit_note_internal(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid,
  p_amount_minor bigint,p_reason text,p_issued_on date default current_date
)
returns table(credit_note_id uuid,credit_note_number text,amount_minor bigint)
language plpgsql security definer set search_path=''
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_credited bigint;
  v_refunded bigint;
  v_year integer;
  v_sequence bigint;
  v_code text;
  v_number text;
  v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_amount_minor is null or p_amount_minor<=0 or p_reason is null
     or length(trim(p_reason)) not between 3 and 500 or p_issued_on is null or p_issued_on>current_date then
    raise exception 'invalid_credit_note' using errcode='22023';
  end if;
  select * into v_invoice from public.invoices i
  where i.id=p_invoice_id and i.organization_id=p_organization_id and i.location_id=p_location_id
  for update;
  if not found or v_invoice.status='cancelled' then raise exception 'invoice_not_creditable' using errcode='22023'; end if;
  if p_issued_on<v_invoice.issue_date then
    raise exception 'credit_note_date_before_invoice' using errcode='22023';
  end if;
  select coalesce(sum(c.amount_minor),0) into v_credited
  from public.invoice_credit_notes c
  where c.organization_id=p_organization_id and c.location_id=p_location_id and c.invoice_id=p_invoice_id;
  if p_amount_minor>v_invoice.total_minor-v_credited then raise exception 'credit_exceeds_invoice_balance' using errcode='22023'; end if;
  select l.code into v_code from public.locations l where l.id=p_location_id and l.organization_id=p_organization_id;
  v_year:=extract(year from p_issued_on)::integer;
  insert into public.invoice_credit_note_counters(organization_id,location_id,document_year,last_number)
  values(p_organization_id,p_location_id,v_year,1)
  on conflict (organization_id,location_id,document_year)
  do update set last_number=public.invoice_credit_note_counters.last_number+1
  returning last_number into v_sequence;
  v_number:='AVO-'||upper(v_code)||'-'||v_year::text||'-'||lpad(v_sequence::text,6,'0');
  insert into public.invoice_credit_notes(organization_id,location_id,invoice_id,credit_note_number,amount_minor,reason,issued_on,created_by)
  values(p_organization_id,p_location_id,p_invoice_id,v_number,p_amount_minor,trim(p_reason),p_issued_on,(select auth.uid()))
  returning id into v_id;
  select coalesce(sum(r.amount_minor),0) into v_refunded from public.invoice_refunds r
  where r.organization_id=p_organization_id and r.location_id=p_location_id and r.invoice_id=p_invoice_id;
  update public.invoices set status=case
    when v_invoice.total_minor-v_credited-p_amount_minor=0 then 'credited'
    when v_invoice.paid_minor-v_refunded>=v_invoice.total_minor-v_credited-p_amount_minor then 'paid'
    when v_invoice.paid_minor-v_refunded>0 then 'partially_paid' else 'sent' end,
    updated_at=now() where id=p_invoice_id;
  return query select v_id,v_number,p_amount_minor;
end;
$function$;

create or replace function private.record_invoice_refund_internal(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid,p_credit_note_id uuid,
  p_amount_minor bigint,p_payment_method text,p_reference text default null,p_refunded_at date default current_date
)
returns table(refund_id uuid,refunded_minor bigint)
language plpgsql security definer set search_path=''
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_note public.invoice_credit_notes%rowtype;
  v_credited bigint;
  v_refunded bigint;
  v_note_refunded bigint;
  v_refundable bigint;
  v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_amount_minor is null or p_amount_minor<=0 or p_payment_method is null
     or p_payment_method not in ('cash','mobile_money','bank_transfer','card','other')
     or p_refunded_at is null or p_refunded_at>current_date or (p_reference is not null and length(p_reference)>160) then
    raise exception 'invalid_invoice_refund' using errcode='22023';
  end if;
  select * into v_invoice from public.invoices i
  where i.id=p_invoice_id and i.organization_id=p_organization_id and i.location_id=p_location_id
  for update;
  if not found or v_invoice.status='cancelled' then raise exception 'invoice_not_refundable' using errcode='22023'; end if;
  select * into v_note from public.invoice_credit_notes c
  where c.id=p_credit_note_id and c.organization_id=p_organization_id and c.location_id=p_location_id and c.invoice_id=p_invoice_id;
  if not found then raise exception 'credit_note_not_found' using errcode='22023'; end if;
  if p_refunded_at<v_note.issued_on then
    raise exception 'refund_date_before_credit_note' using errcode='22023';
  end if;
  select coalesce(sum(amount_minor),0) into v_credited from public.invoice_credit_notes
  where organization_id=p_organization_id and location_id=p_location_id and invoice_id=p_invoice_id;
  select coalesce(sum(amount_minor),0) into v_refunded from public.invoice_refunds
  where organization_id=p_organization_id and location_id=p_location_id and invoice_id=p_invoice_id;
  select coalesce(sum(amount_minor),0) into v_note_refunded from public.invoice_refunds
  where organization_id=p_organization_id and location_id=p_location_id and credit_note_id=p_credit_note_id;
  v_refundable:=greatest(0,v_invoice.paid_minor-(v_invoice.total_minor-v_credited)-v_refunded);
  if p_amount_minor>least(v_note.amount_minor-v_note_refunded,v_refundable) then
    raise exception 'refund_exceeds_paid_credit' using errcode='22023';
  end if;
  insert into public.invoice_refunds(organization_id,location_id,invoice_id,credit_note_id,amount_minor,currency,payment_method,reference,refunded_at,created_by)
  values(p_organization_id,p_location_id,p_invoice_id,p_credit_note_id,p_amount_minor,v_invoice.currency,p_payment_method,nullif(trim(coalesce(p_reference,'')),''),p_refunded_at,(select auth.uid()))
  returning id into v_id;
  v_refunded:=v_refunded+p_amount_minor;
  update public.invoices set
    status=case when v_invoice.total_minor-v_credited=0 then 'credited'
      when v_invoice.paid_minor-v_refunded>=v_invoice.total_minor-v_credited then 'paid'
      when v_invoice.paid_minor-v_refunded>0 then 'partially_paid' else 'sent' end,
    updated_at=now()
  where id=p_invoice_id;
  return query select v_id,v_refunded;
end;
$function$;

revoke all on function private.create_invoice_credit_note_internal(uuid,uuid,uuid,bigint,text,date) from public,anon;
revoke all on function private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date) from public,anon;
grant execute on function private.create_invoice_credit_note_internal(uuid,uuid,uuid,bigint,text,date) to authenticated,service_role;
grant execute on function private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date) to authenticated,service_role;
