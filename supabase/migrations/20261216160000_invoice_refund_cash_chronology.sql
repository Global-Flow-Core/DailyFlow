-- Enforce cash chronology for invoice refunds and payments.
-- A refund may only be dated after cash has actually been received and after
-- all previously recorded refunds for that invoice. This prevents backdated
-- refunds from consuming future receipts or invalidating an existing timeline.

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
  v_paid_by_date bigint;
  v_credited_by_date bigint;
  v_refunded_by_date bigint;
  v_latest_refund_date date;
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

  -- Keep refund dates monotonic per invoice. Otherwise adding a backdated
  -- refund could invalidate a later refund that was already accepted.
  select max(r.refunded_at) into v_latest_refund_date
  from public.invoice_refunds r
  where r.organization_id=p_organization_id and r.location_id=p_location_id and r.invoice_id=p_invoice_id;
  if v_latest_refund_date is not null and p_refunded_at<v_latest_refund_date then
    raise exception 'refund_date_precedes_existing_refund' using errcode='22023';
  end if;

  select coalesce(sum(c.amount_minor),0) into v_credited
  from public.invoice_credit_notes c
  where c.organization_id=p_organization_id and c.location_id=p_location_id and c.invoice_id=p_invoice_id;
  select coalesce(sum(r.amount_minor),0) into v_refunded
  from public.invoice_refunds r
  where r.organization_id=p_organization_id and r.location_id=p_location_id and r.invoice_id=p_invoice_id;
  select coalesce(sum(r.amount_minor),0) into v_note_refunded
  from public.invoice_refunds r
  where r.organization_id=p_organization_id and r.location_id=p_location_id and r.credit_note_id=p_credit_note_id;

  -- Calculate the available refund from cash received by the refund date,
  -- less the invoice balance remaining after credit notes issued by that date
  -- and less all refunds already recorded by that date.
  select coalesce(sum(p.amount_minor),0) into v_paid_by_date
  from public.invoice_payments p
  where p.organization_id=p_organization_id and p.location_id=p_location_id
    and p.invoice_id=p_invoice_id and p.received_at<=p_refunded_at;
  select coalesce(sum(c.amount_minor),0) into v_credited_by_date
  from public.invoice_credit_notes c
  where c.organization_id=p_organization_id and c.location_id=p_location_id
    and c.invoice_id=p_invoice_id and c.issued_on<=p_refunded_at;
  select coalesce(sum(r.amount_minor),0) into v_refunded_by_date
  from public.invoice_refunds r
  where r.organization_id=p_organization_id and r.location_id=p_location_id
    and r.invoice_id=p_invoice_id and r.refunded_at<=p_refunded_at;

  v_refundable:=greatest(
    0,
    v_paid_by_date-greatest(0,v_invoice.total_minor-v_credited_by_date)-v_refunded_by_date
  );
  if p_amount_minor>least(v_note.amount_minor-v_note_refunded,v_refundable) then
    raise exception 'refund_exceeds_paid_credit' using errcode='22023';
  end if;

  insert into public.invoice_refunds(
    organization_id,location_id,invoice_id,credit_note_id,amount_minor,currency,
    payment_method,reference,refunded_at,created_by
  )
  values(
    p_organization_id,p_location_id,p_invoice_id,p_credit_note_id,p_amount_minor,
    v_invoice.currency,p_payment_method,nullif(trim(coalesce(p_reference,'')),''),p_refunded_at,(select auth.uid())
  )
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

create or replace function private.record_invoice_payment_internal(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid,p_amount_minor bigint,
  p_currency text,p_payment_method text,p_reference text default null,p_received_at date default current_date
)
returns table(invoice_id uuid,paid_minor bigint,invoice_status text)
language plpgsql security definer set search_path=''
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_credited bigint;
  v_refunded bigint;
  v_new_paid bigint;
  v_new_status text;
  v_adjusted_total bigint;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501'; end if;
  if p_amount_minor is null or p_amount_minor<=0 or p_currency is null or p_currency !~ '^[A-Z]{3}$'
     or p_payment_method is null or p_payment_method not in ('cash','mobile_money','bank_transfer','card','other')
     or p_received_at is null or p_received_at>current_date or (p_reference is not null and length(p_reference)>160) then
    raise exception 'invalid_invoice_payment' using errcode='22023';
  end if;
  select * into v_invoice from public.invoices i
  where i.id=p_invoice_id and i.organization_id=p_organization_id and i.location_id=p_location_id for update;
  if not found or v_invoice.status in ('cancelled','credited') then raise exception 'invoice_not_payable' using errcode='22023'; end if;
  if p_received_at<v_invoice.issue_date then
    raise exception 'payment_date_before_invoice' using errcode='22023';
  end if;
  select coalesce(sum(c.amount_minor),0) into v_credited from public.invoice_credit_notes c
  where c.organization_id=p_organization_id and c.location_id=p_location_id and c.invoice_id=p_invoice_id;
  select coalesce(sum(r.amount_minor),0) into v_refunded from public.invoice_refunds r
  where r.organization_id=p_organization_id and r.location_id=p_location_id and r.invoice_id=p_invoice_id;
  v_adjusted_total:=v_invoice.total_minor-v_credited;
  if p_currency<>v_invoice.currency or p_amount_minor>greatest(0,v_adjusted_total-(v_invoice.paid_minor-v_refunded)) then
    raise exception 'invalid_invoice_payment_amount' using errcode='22023';
  end if;
  v_new_paid:=v_invoice.paid_minor+p_amount_minor;
  v_new_status:=case when v_new_paid-v_refunded>=v_adjusted_total then 'paid' else 'partially_paid' end;
  insert into public.invoice_payments(
    organization_id,location_id,invoice_id,amount_minor,currency,payment_method,reference,received_at,created_by
  )
  values(
    p_organization_id,p_location_id,p_invoice_id,p_amount_minor,p_currency,p_payment_method,
    nullif(trim(coalesce(p_reference,'')),''),p_received_at,(select auth.uid())
  );
  update public.invoices set paid_minor=v_new_paid,status=v_new_status,updated_at=now()
  where id=p_invoice_id and organization_id=p_organization_id and location_id=p_location_id;
  return query select p_invoice_id,v_new_paid,v_new_status;
end;
$function$;

revoke all on function private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date) from public,anon;
revoke all on function private.record_invoice_payment_internal(uuid,uuid,uuid,bigint,text,text,text,date) from public,anon;
grant execute on function private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date) to authenticated,service_role;
grant execute on function private.record_invoice_payment_internal(uuid,uuid,uuid,bigint,text,text,text,date) to authenticated,service_role;
