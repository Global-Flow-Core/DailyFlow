-- Do not expose currency or payment method through operational activity
-- events. These details are visible only on finance-scoped activity rows.
do $$
declare
  v_definition text;
  v_original_currency text := '''currency'', v_row->>''currency'',';
  v_replacement_currency text := '''currency'', case when v_visibility = ''finance'' then v_row->>''currency'' else null end,';
  v_original_payment_method text := '''payment_method'', v_row->>''payment_method'',';
  v_replacement_payment_method text := '''payment_method'', case when v_visibility = ''finance'' then v_row->>''payment_method'' else null end,';
begin
  select pg_get_functiondef('private.capture_activity_event()'::regprocedure)
    into v_definition;

  if position(v_original_currency in v_definition) > 0 then
    v_definition := replace(v_definition,v_original_currency,v_replacement_currency);
  elsif position(v_replacement_currency in v_definition) = 0 then
    raise exception 'Could not locate currency field in capture_activity_event';
  end if;

  if position(v_original_payment_method in v_definition) > 0 then
    v_definition := replace(v_definition,v_original_payment_method,v_replacement_payment_method);
  elsif position(v_replacement_payment_method in v_definition) = 0 then
    raise exception 'Could not locate payment_method field in capture_activity_event';
  end if;

  execute v_definition;
end;
$$;

-- Redact historical non-finance activity rows created after the first
-- amount-only redaction migration.
update public.activity_events
set details = details - 'amount_minor' - 'total_minor' - 'currency' - 'payment_method'
where visibility <> 'finance'
  and details ?| array['amount_minor','total_minor','currency','payment_method'];
