do $migration$
declare
  v_signature text;
  v_definition text;
  v_updated_definition text;
  v_signatures text[] := array[
    'public.create_expense(uuid,uuid,text,text,bigint,text,date,text,text,text)',
    'public.create_other_revenue(uuid,uuid,text,text,bigint,text,date,text,text,text)',
    'public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)',
    'public.create_platform_subscription_promotion(text,text,text,text,numeric,text[],timestamptz,timestamptz,integer,integer)'
  ];
begin
  foreach v_signature in array v_signatures loop
    if to_regprocedure(v_signature) is null then
      raise exception 'Expected sensitive RPC not found: %', v_signature;
    end if;
    select pg_get_functiondef(to_regprocedure(v_signature)) into v_definition;
    if position('private.has_active_auth_session()' in v_definition) > 0 then
      continue;
    end if;
    v_updated_definition := replace(
      v_definition,
      'begin' || chr(10),
      'begin' || chr(10) ||
      '  if not private.has_active_auth_session() then' || chr(10) ||
      '    raise exception ''active_auth_session_required'' using errcode = ''28000'';' || chr(10) ||
      '  end if;' || chr(10)
    );
    if v_updated_definition = v_definition then
      raise exception 'Could not inject session guard into %', v_signature;
    end if;
    execute v_updated_definition;
  end loop;
end;
$migration$;
