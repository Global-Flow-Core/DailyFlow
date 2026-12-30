-- Transactional Phase 3 finance reconciliation scenarios.
-- Run against a staging database with an owner who can access two active locations.
-- All fixture rows are rolled back at the end; no persistent business data is created.

begin;

do $test$
declare
  v_org uuid;
  v_user uuid;
  v_session_id uuid;
  v_timezone text;
  v_locations uuid[];
  v_hq uuid;
  v_other uuid;
  v_today date;
  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_c uuid := gen_random_uuid();
  v_overdue uuid := gen_random_uuid();
  v_note uuid;
  v_suffix text := upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  v_before_hq record;
  v_after_hq record;
  v_before_other record;
  v_after_other record;
  v_before_all record;
  v_after_all record;
begin
  select o.id,o.owner_user_id,o.timezone,
         (select s.id from auth.sessions s where s.user_id=o.owner_user_id and s.not_after>now() order by s.created_at desc limit 1),
         array_agg(l.id order by l.is_primary desc,l.created_at asc)
    into v_org,v_user,v_timezone,v_session_id,v_locations
  from public.organizations o
  join public.locations l on l.organization_id=o.id and l.is_active
  group by o.id,o.owner_user_id,o.timezone
  having count(*)>=2
  order by o.created_at desc
  limit 1;

  if v_org is null or coalesce(array_length(v_locations,1),0)<2 then
    raise exception 'two_active_locations_required_for_reconciliation_test';
  end if;
  if v_session_id is null then
    raise exception 'active_owner_session_required_for_reconciliation_test';
  end if;
  v_hq:=v_locations[1];
  v_other:=v_locations[2];
  v_today:=timezone(v_timezone,now())::date;
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub',v_user::text,'session_id',v_session_id::text,'role','authenticated')::text,
    true
  );
  perform set_config('request.jwt.claim.session_id',v_session_id::text,true);

  if not private.has_permission(v_org,'finance.manage')
     or not private.has_permission(v_org,'finance.read')
     or not private.has_permission(v_org,'sales.read')
     or not private.can_access_location(v_hq)
     or not private.can_access_location(v_other) then
    raise exception 'staging_owner_finance_permissions_missing';
  end if;

  select * into v_before_hq
  from public.get_finance_report_summary(v_org,v_hq,v_today-40,v_today);
  select * into v_before_other
  from public.get_finance_report_summary(v_org,v_other,v_today-40,v_today);
  select * into v_before_all
  from public.get_finance_report_summary(v_org,null,v_today-40,v_today);

  -- Keep an unpaid overdue invoice to exercise the "overdue" state independently.
  insert into public.invoices(
    id,organization_id,location_id,invoice_number,status,issue_date,due_date,currency,
    subtotal_minor,discount_minor,tax_minor,total_minor,paid_minor,created_by
  ) values(
    v_overdue,v_org,v_hq,'QA-RECON-OVERDUE-'||v_suffix,'sent',
    v_today-30,v_today-1,'XOF',250000,0,0,250000,0,v_user
  );
  if not exists(
    select 1 from public.invoices i
    where i.id=v_overdue and i.status in ('sent','partially_paid')
      and i.paid_minor<i.total_minor and i.due_date<v_today
  ) then raise exception 'overdue_invoice_state_not_detected'; end if;

  -- Invoice A: two partial receipts settle the invoice, then a credit note
  -- is refunded in multiple chronological instalments.
  insert into public.invoices(
    id,organization_id,location_id,invoice_number,status,issue_date,due_date,currency,
    subtotal_minor,discount_minor,tax_minor,total_minor,paid_minor,created_by
  ) values(
    v_a,v_org,v_hq,'QA-RECON-A-'||v_suffix,'sent',
    v_today-30,v_today-10,'XOF',1000000,0,0,1000000,0,v_user
  );

  perform * from public.record_invoice_payment(
    v_org,v_hq,v_a,400000,'XOF','bank_transfer','QA-RECON-A1',v_today-20
  );
  if not exists(select 1 from public.invoices where id=v_a and status='partially_paid' and paid_minor=400000) then
    raise exception 'first_partial_payment_status_incorrect';
  end if;

  perform * from public.record_invoice_payment(
    v_org,v_hq,v_a,600000,'XOF','mobile_money','QA-RECON-A2',v_today-5
  );
  if not exists(select 1 from public.invoices where id=v_a and status='paid' and paid_minor=1000000) then
    raise exception 'second_partial_payment_did_not_set_paid';
  end if;

  begin
    perform * from public.record_invoice_payment(
      v_org,v_hq,v_a,1,'XOF','cash','QA-RECON-OVERPAY',v_today-4
    );
    raise exception 'invoice_overpayment_was_not_rejected';
  exception when sqlstate '22023' then
    if sqlerrm not in ('invalid_invoice_payment_amount','invalid_invoice_payment') then raise; end if;
  end;

  begin
    perform * from public.record_invoice_payment(
      v_org,v_hq,v_a,1,'XOF','cash','QA-RECON-BEFORE-ISSUE',v_today-31
    );
    raise exception 'payment_before_invoice_issue_was_not_rejected';
  exception when sqlstate '22023' then
    if sqlerrm<>'payment_date_before_invoice' then raise; end if;
  end;

  select credit_note_id into v_note
  from public.create_invoice_credit_note(
    v_org,v_hq,v_a,300000,'QA partial credit note',v_today-4
  );

  perform * from public.record_invoice_refund(
    v_org,v_hq,v_a,v_note,100000,'bank_transfer','QA-RECON-REFUND-A1',v_today-3
  );
  perform * from public.record_invoice_refund(
    v_org,v_hq,v_a,v_note,100000,'cash','QA-RECON-REFUND-A2',v_today-2
  );

  begin
    perform * from public.record_invoice_refund(
      v_org,v_hq,v_a,v_note,1,'cash','QA-RECON-BACKDATED',v_today-3
    );
    raise exception 'backdated_refund_was_not_rejected';
  exception when sqlstate '22023' then
    if sqlerrm<>'refund_date_precedes_existing_refund' then raise; end if;
  end;

  -- The final instalment consumes the remaining credited amount.
  perform * from public.record_invoice_refund(
    v_org,v_hq,v_a,v_note,100000,'cash','QA-RECON-REFUND-A3',v_today-1
  );
  begin
    perform * from public.record_invoice_refund(
      v_org,v_hq,v_a,v_note,1,'cash','QA-RECON-REFUND-EXCESS',v_today
    );
    raise exception 'refund_above_credit_note_was_not_rejected';
  exception when sqlstate '22023' then
    if sqlerrm<>'refund_exceeds_paid_credit' then raise; end if;
  end;

  -- Invoice B belongs to the second establishment.
  insert into public.invoices(
    id,organization_id,location_id,invoice_number,status,issue_date,due_date,currency,
    subtotal_minor,discount_minor,tax_minor,total_minor,paid_minor,created_by
  ) values(
    v_b,v_org,v_other,'QA-RECON-B-'||v_suffix,'sent',
    v_today-20,v_today-5,'XOF',500000,0,0,500000,0,v_user
  );
  perform * from public.record_invoice_payment(
    v_org,v_other,v_b,500000,'XOF','cash','QA-RECON-B1',v_today-4
  );

  -- Invoice C proves that a later-dated receipt cannot fund an earlier refund.
  insert into public.invoices(
    id,organization_id,location_id,invoice_number,status,issue_date,due_date,currency,
    subtotal_minor,discount_minor,tax_minor,total_minor,paid_minor,created_by
  ) values(
    v_c,v_org,v_hq,'QA-RECON-C-'||v_suffix,'sent',
    v_today-15,v_today-1,'XOF',1000000,0,0,1000000,0,v_user
  );
  perform * from public.record_invoice_payment(
    v_org,v_hq,v_c,500000,'XOF','cash','QA-RECON-C1',v_today-5
  );
  perform * from public.record_invoice_payment(
    v_org,v_hq,v_c,500000,'XOF','cash','QA-RECON-C2',v_today-2
  );
  select credit_note_id into v_note
  from public.create_invoice_credit_note(
    v_org,v_hq,v_c,500000,'QA credit before second receipt',v_today-4
  );

  begin
    perform * from public.record_invoice_refund(
      v_org,v_hq,v_c,v_note,1,'cash','QA-RECON-FUTURE-CASH',v_today-4
    );
    raise exception 'future_receipt_funded_backdated_refund';
  exception when sqlstate '22023' then
    if sqlerrm<>'refund_exceeds_paid_credit' then raise; end if;
  end;

  -- The reports must reconcile by establishment and for the whole organization.
  select * into v_after_hq
  from public.get_finance_report_summary(v_org,v_hq,v_today-40,v_today);
  if v_after_hq.invoice_received_minor-v_before_hq.invoice_received_minor<>2000000
     or v_after_hq.invoice_refunds_minor-v_before_hq.invoice_refunds_minor<>300000
     or v_after_hq.invoice_payment_count-v_before_hq.invoice_payment_count<>4
     or v_after_hq.invoice_refund_count-v_before_hq.invoice_refund_count<>3 then
    raise exception 'hq_report_reconciliation_failed: %',row_to_json(v_after_hq);
  end if;

  select * into v_after_other
  from public.get_finance_report_summary(v_org,v_other,v_today-40,v_today);
  if v_after_other.invoice_received_minor-v_before_other.invoice_received_minor<>500000
     or v_after_other.invoice_refunds_minor-v_before_other.invoice_refunds_minor<>0
     or v_after_other.invoice_payment_count-v_before_other.invoice_payment_count<>1
     or v_after_other.invoice_refund_count-v_before_other.invoice_refund_count<>0 then
    raise exception 'second_location_report_reconciliation_failed: %',row_to_json(v_after_other);
  end if;

  select * into v_after_all
  from public.get_finance_report_summary(v_org,null,v_today-40,v_today);
  if v_after_all.invoice_received_minor-v_before_all.invoice_received_minor<>2500000
     or v_after_all.invoice_refunds_minor-v_before_all.invoice_refunds_minor<>300000
     or v_after_all.invoice_payment_count-v_before_all.invoice_payment_count<>5
     or v_after_all.invoice_refund_count-v_before_all.invoice_refund_count<>3 then
    raise exception 'organization_report_reconciliation_failed: %',row_to_json(v_after_all);
  end if;

  raise notice 'PASS: overdue invoices, partial payments, overpayment rejection, refund chronology, date-bounded cash, and multi-location report reconciliation';
end
$test$;


-- Additional exact-arithmetic and local-date quote-conversion checks.
do $test$
declare
  v_org uuid;
  v_user uuid;
  v_location uuid;
  v_timezone text;
  v_today date;
  v_invoice record;
  v_quote record;
  v_conversion record;
  v_invoice_row public.invoices%rowtype;
  v_quote_row public.quotes%rowtype;
  v_items jsonb := '[
    {"description":"QA fractional line A","quantity":"1.5","unit_price_minor":"101","discount_minor":"1","tax_rate_bps":"1800"},
    {"description":"QA fractional line B","quantity":"0.5","unit_price_minor":"101","discount_minor":"0","tax_rate_bps":"1800"}
  ]'::jsonb;
begin
  select o.id,o.owner_user_id,o.timezone,l.id
    into v_org,v_user,v_timezone,v_location
  from public.organizations o
  join public.locations l on l.organization_id=o.id and l.is_active
  order by o.created_at desc,l.is_primary desc,l.created_at asc
  limit 1;

  if v_org is null then raise exception 'active_staging_organization_required'; end if;
  v_today:=timezone(v_timezone,now())::date;
  perform set_config('request.jwt.claim.sub',v_user::text,true);

  if not private.has_permission(v_org,'finance.manage')
     or not private.can_access_location(v_location) then
    raise exception 'staging_owner_finance_permissions_missing';
  end if;

  select * into v_invoice
  from public.create_invoice(v_org,v_location,null,v_today,v_today+10,v_items,'QA exact arithmetic');

  select * into v_invoice_row from public.invoices where id=v_invoice.invoice_id;
  if v_invoice_row.subtotal_minor<>203
     or v_invoice_row.discount_minor<>1
     or v_invoice_row.tax_minor<>36
     or v_invoice_row.total_minor<>238
     or v_invoice.total_minor<>238 then
    raise exception 'invoice_line_rounding_mismatch: %',row_to_json(v_invoice_row);
  end if;

  if (select count(*) from public.invoice_items where invoice_id=v_invoice.invoice_id)<>2
     or (select sum(line_total_minor) from public.invoice_items where invoice_id=v_invoice.invoice_id)<>238 then
    raise exception 'invoice_item_totals_do_not_reconcile';
  end if;

  select * into v_quote
  from public.create_quote(v_org,v_location,null,v_today,v_today,v_items,'QA local-date conversion');

  select * into v_quote_row from public.quotes where id=v_quote.quote_id;
  if v_quote_row.subtotal_minor<>203
     or v_quote_row.discount_minor<>1
     or v_quote_row.tax_minor<>36
     or v_quote_row.total_minor<>238
     or v_quote.total_minor<>238 then
    raise exception 'quote_line_rounding_mismatch: %',row_to_json(v_quote_row);
  end if;

  perform * from public.update_quote_status(v_org,v_location,v_quote.quote_id,'accepted');
  select * into v_conversion
  from public.convert_quote_to_invoice(v_org,v_location,v_quote.quote_id,v_today+7);

  select * into v_invoice_row from public.invoices where id=v_conversion.invoice_id;
  if v_invoice_row.issue_date<>v_today
     or v_invoice_row.due_date<>v_today+7
     or v_invoice_row.total_minor<>238
     or v_invoice_row.subtotal_minor<>203
     or v_invoice_row.discount_minor<>1
     or v_invoice_row.tax_minor<>36 then
    raise exception 'converted_invoice_date_or_total_mismatch: %',row_to_json(v_invoice_row);
  end if;

  if (select count(*) from public.invoice_items where invoice_id=v_conversion.invoice_id)<>2
     or (select sum(line_total_minor) from public.invoice_items where invoice_id=v_conversion.invoice_id)<>238 then
    raise exception 'converted_invoice_items_do_not_reconcile';
  end if;

  if not exists(select 1 from public.quotes q where q.id=v_quote.quote_id
    and q.status='converted' and q.converted_invoice_id=v_conversion.invoice_id) then
    raise exception 'quote_conversion_link_missing';
  end if;

  begin
    perform * from public.convert_quote_to_invoice(v_org,v_location,v_quote.quote_id,v_today+7);
    raise exception 'duplicate_quote_conversion_was_not_rejected';
  exception when sqlstate '22023' then
    if sqlerrm<>'quote_not_convertible' then raise; end if;
  end;

  raise notice 'PASS: exact invoice/quote line rounding, local-date conversion, due-date validation and duplicate conversion rejection';
end
$test$;

rollback;

select 'Phase 3 transactional invoice reconciliation scenarios passed; all fixtures rolled back' as result;
