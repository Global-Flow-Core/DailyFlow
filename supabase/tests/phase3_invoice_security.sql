-- Read-only security assertions for DailyFlow Phase 3D-1 invoices.
do $$
declare
  v_table text;
  v_tables text[] := array['invoices','invoice_items','invoice_payments','invoice_credit_notes','invoice_refunds'];
  v_credit_definition text;
  v_refund_definition text;
  v_payment_definition text;
begin
  if to_regclass('public.invoice_audit_actor_id_idx') is null
     or to_regclass('public.invoice_credit_notes_created_by_idx') is null
     or to_regclass('public.invoice_refunds_created_by_idx') is null
     or to_regclass('public.invoice_refunds_credit_note_fk_idx') is null then
    raise exception 'invoice_audit_foreign_key_indexes_missing';
  end if;
  foreach v_table in array v_tables loop
    if not (select relrowsecurity from pg_class where oid=to_regclass('public.'||v_table)) then
      raise exception 'invoice_rls_missing_on_%',v_table;
    end if;
    if has_table_privilege('authenticated','public.'||v_table,'INSERT')
       or has_table_privilege('authenticated','public.'||v_table,'UPDATE')
       or has_table_privilege('authenticated','public.'||v_table,'DELETE') then
      raise exception 'direct_invoice_writes_not_revoked_on_%',v_table;
    end if;
    if not has_table_privilege('authenticated','public.'||v_table,'SELECT') then
      raise exception 'invoice_select_grant_missing_on_%',v_table;
    end if;
  end loop;
  if to_regclass('public.document_counters') is not null or to_regclass('private.document_counters') is null then
    raise exception 'document_counters_must_live_in_private_schema';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='invoice_credit_note_counters' and policyname='invoice_credit_note_counters_explicit_deny' and qual='false' and with_check='false') then
    raise exception 'credit_note_counter_explicit_deny_policy_missing';
  end if;
  if has_table_privilege('authenticated','private.document_counters','SELECT')
     or has_table_privilege('authenticated','private.document_counters','INSERT')
     or has_table_privilege('authenticated','private.document_counters','UPDATE') then
    raise exception 'document_counters_must_not_be_client_accessible';
  end if;
  if has_function_privilege('anon','public.create_invoice_credit_note(uuid,uuid,uuid,bigint,text,date)','EXECUTE')
     or has_function_privilege('anon','public.record_invoice_refund(uuid,uuid,uuid,uuid,bigint,text,text,date)','EXECUTE')
     or has_function_privilege('anon','public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text)','EXECUTE')
     or has_function_privilege('anon','private.create_invoice_internal(uuid,uuid,uuid,date,date,jsonb,text)','EXECUTE')
     or has_function_privilege('anon','public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date)','EXECUTE')
     or has_function_privilege('anon','public.cancel_unpaid_invoice(uuid,uuid,uuid)','EXECUTE') then
    raise exception 'anon_invoice_rpc_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.create_invoice_credit_note(uuid,uuid,uuid,bigint,text,date)','EXECUTE')
     or not has_function_privilege('authenticated','public.record_invoice_refund(uuid,uuid,uuid,uuid,bigint,text,text,date)','EXECUTE')
     or not has_function_privilege('authenticated','public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text)','EXECUTE')
     or not has_function_privilege('authenticated','private.create_invoice_internal(uuid,uuid,uuid,date,date,jsonb,text)','EXECUTE')
     or not has_function_privilege('authenticated','public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date)','EXECUTE')
     or not has_function_privilege('authenticated','public.cancel_unpaid_invoice(uuid,uuid,uuid)','EXECUTE') then
    raise exception 'authenticated_invoice_rpc_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.create_invoice_credit_note(uuid,uuid,uuid,bigint,text,date)'::regprocedure,
    'public.record_invoice_refund(uuid,uuid,uuid,uuid,bigint,text,text,date)'::regprocedure,
    'public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date)'::regprocedure,
    'public.cancel_unpaid_invoice(uuid,uuid,uuid)'::regprocedure,
    'public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure
  ) and not p.prosecdef and p.proconfig @> array['search_path=""']) <> 5 then
    raise exception 'invoice_public_wrappers_must_be_invoker_with_empty_search_path';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'private.create_invoice_credit_note_internal(uuid,uuid,uuid,bigint,text,date)'::regprocedure,
    'private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date)'::regprocedure,
    'private.record_invoice_payment_internal(uuid,uuid,uuid,bigint,text,text,text,date)'::regprocedure,
    'private.cancel_unpaid_invoice_internal(uuid,uuid,uuid)'::regprocedure,
    'private.create_invoice_internal(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 5 then
    raise exception 'invoice_private_helpers_must_be_definer_with_empty_search_path';
  end if;
  if (select p.prosecdef or not (p.proconfig @> array['search_path=""'])
    from pg_proc p where p.oid='public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure) then
    raise exception 'create_invoice_public_wrapper_security_configuration_invalid';
  end if;
  if not (select p.prosecdef and p.proconfig @> array['search_path=""']
    from pg_proc p where p.oid='private.create_invoice_internal(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure) then
    raise exception 'create_invoice_private_helper_security_configuration_invalid';
  end if;
  if has_table_privilege('authenticated','public.invoice_credit_notes','INSERT')
     or has_table_privilege('authenticated','public.invoice_refunds','INSERT') then
    raise exception 'direct_credit_note_or_refund_writes_must_be_revoked';
  end if;
  if not exists(select 1 from pg_trigger where tgname='invoice_credit_note_audit_after_insert' and not tgisinternal)
     or not exists(select 1 from pg_trigger where tgname='invoice_refund_audit_after_insert' and not tgisinternal) then
    raise exception 'invoice_adjustment_audit_triggers_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid='private.capture_invoice_adjustment_audit()'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""'])<>1
     or has_function_privilege('authenticated','private.capture_invoice_adjustment_audit()','EXECUTE') then
    raise exception 'invoice_adjustment_audit_trigger_security_invalid';
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.invoice_audit_events'::regclass
      and conname='invoice_audit_events_action_check'
      and pg_get_constraintdef(oid) like '%credit_note_issued%'
      and pg_get_constraintdef(oid) like '%refund_recorded%') then
    raise exception 'invoice_adjustment_audit_actions_missing';
  end if;
  v_credit_definition:=pg_get_functiondef('private.create_invoice_credit_note_internal(uuid,uuid,uuid,bigint,text,date)'::regprocedure);
  v_refund_definition:=pg_get_functiondef('private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date)'::regprocedure);
  v_payment_definition:=pg_get_functiondef('private.record_invoice_payment_internal(uuid,uuid,uuid,bigint,text,text,text,date)'::regprocedure);
  if position('p_issued_on<v_invoice.issue_date' in v_credit_definition)=0
     or position('p_refunded_at<v_note.issued_on' in v_refund_definition)=0
     or position('p_payment_method is null' in v_refund_definition)=0
     or position('received_at<=p_refunded_at' in v_refund_definition)=0
     or position('issued_on<=p_refunded_at' in v_refund_definition)=0
     or position('refunded_at<=p_refunded_at' in v_refund_definition)=0
     or position('v_paid_by_date-greatest(0,v_invoice.total_minor-v_credited_by_date)-v_refunded_by_date' in v_refund_definition)=0
     or position('p_refunded_at<v_latest_refund_date' in v_refund_definition)=0
     or position('refund_date_precedes_existing_refund' in v_refund_definition)=0
     or position('p_received_at<v_invoice.issue_date' in v_payment_definition)=0
     or position('private.has_permission' in v_refund_definition)=0
     or position('finance.manage' in v_refund_definition)=0
     or position('private.can_access_location' in v_refund_definition)=0
     or position('private.has_permission' in v_payment_definition)=0
     or position('finance.manage' in v_payment_definition)=0
     or position('private.can_access_location' in v_payment_definition)=0 then
    raise exception 'invoice_cash_chronology_validation_missing';
  end if;
  if position('invoice_credit_notes' in pg_get_functiondef('private.cancel_unpaid_invoice_internal(uuid,uuid,uuid)'::regprocedure))=0 then
    raise exception 'invoice_cancel_must_preserve_credit_note_history';
  end if;
end
$$;
select 'Phase 3D-1 invoice RLS, RPC grants and cash chronology verified' as result;
