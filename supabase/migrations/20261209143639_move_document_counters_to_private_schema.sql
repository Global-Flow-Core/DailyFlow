-- Keep sequential document counters outside the exposed public API schema.
alter table public.document_counters set schema private;
revoke all on private.document_counters from public,anon,authenticated;

do $$
declare
  v_signature regprocedure;
  v_definition text;
  v_functions regprocedure[] := array[
    'public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure,
    'public.create_quote(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure,
    'public.convert_quote_to_invoice(uuid,uuid,uuid,date)'::regprocedure
  ];
begin
  foreach v_signature in array v_functions loop
    v_definition := pg_get_functiondef(v_signature);
    v_definition := replace(v_definition,'public.document_counters','private.document_counters');
    execute v_definition;
  end loop;
end
$$;

comment on table private.document_counters is
  'Internal invoice/quote number counters. Kept outside the exposed API schema and writable only by SECURITY DEFINER document RPCs.';

