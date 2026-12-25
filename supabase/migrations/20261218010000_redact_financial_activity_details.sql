-- Prevent operational users with sales.read from seeing financial amounts
-- through the activity feed. Finance-only event details remain available to
-- members with finance.read through the existing activity_events RLS policy.

do $$
declare
  v_definition text;
  v_original text := '''amount_minor'', coalesce(v_row->>''amount_minor'',v_row->>''total_minor''),';
  v_replacement text := '''amount_minor'', case when v_visibility = ''finance'' then coalesce(v_row->>''amount_minor'',v_row->>''total_minor'') else null end,';
begin
  select pg_get_functiondef('private.capture_activity_event()'::regprocedure)
    into v_definition;

  if position(v_replacement in v_definition) > 0 then
    -- Already hardened; keep this migration safe to re-run.
    return;
  end if;

  if position(v_original in v_definition) = 0 then
    raise exception 'Could not locate financial amount field in capture_activity_event';
  end if;

  v_definition := replace(v_definition, v_original, v_replacement);
  execute v_definition;
end;
$$;

-- Redact historical non-finance activity rows too: RLS permits sales readers
-- to see sales events, so previously stored amount details must not remain.
update public.activity_events
set details = details - 'amount_minor' - 'currency' - 'payment_method'
where visibility <> 'finance'
  and details ?| array['amount_minor', 'currency', 'payment_method'];
