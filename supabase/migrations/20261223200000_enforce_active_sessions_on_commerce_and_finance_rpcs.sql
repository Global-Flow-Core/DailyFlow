do $migration$
declare
  v_signature text;
  v_oid oid;
  v_definition text;
  v_updated text;
  v_signatures text[] := array[
    'public.complete_sale(uuid,uuid,uuid,bigint,text,text)',
    'public.create_organization_promotion(uuid,text,text,text,numeric,timestamptz,timestamptz,bigint,integer,uuid[])',
    'public.create_product(uuid,uuid,text,text,text,text,text,bigint,bigint,boolean)',
    'public.create_sale_draft(uuid,uuid,uuid,text,jsonb)',
    'public.get_own_sales_amount_rows(uuid,uuid)',
    'public.get_product_costs(uuid)',
    'public.get_sales_financial_rows(uuid,uuid)',
    'public.record_manual_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)',
    'public.record_supplier_inventory_purchase(uuid,uuid,uuid,uuid,numeric,text)',
    'public.set_organization_promotion_status(uuid,uuid,text)',
    'public.transfer_inventory_between_locations(uuid,uuid,uuid,uuid,numeric,text)',
    'public.update_customer_feedback_status(uuid,uuid,text)',
    'public.update_organization_promotion(uuid,uuid,text,text,text,text,numeric,timestamptz,timestamptz,bigint,integer,uuid[])',
    'public.void_sale_draft(uuid,uuid,uuid)'
  ];
begin
  foreach v_signature in array v_signatures loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then raise exception 'required_function_missing: %',v_signature; end if;
    if not has_function_privilege('authenticated',v_oid,'execute') then
      raise exception 'authenticated_execute_not_granted: %',v_signature;
    end if;
    v_definition := pg_get_functiondef(v_oid);
    if position('private.has_active_auth_session()' in v_definition)>0 then continue; end if;
    v_updated := regexp_replace(
      v_definition,
      E'\\mBEGIN\\M',
      E'BEGIN\n  if not private.has_active_auth_session() then\n    raise exception ''active_auth_session_required'' using errcode = ''28000'';\n  end if;\n',
      1,1,'i'
    );
    if v_updated=v_definition then raise exception 'could_not_insert_session_guard: %',v_signature; end if;
    execute v_updated;
  end loop;
end;
$migration$;