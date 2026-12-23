do $test$
declare
  v_signature text;
  v_oid oid;
  v_definition text;
  v_signatures text[] := array[
    'public.complete_sale(uuid,uuid,uuid,bigint,text,text)',
    'public.create_organization_promotion(uuid,text,text,text,text,numeric,timestamptz,timestamptz,bigint,integer,uuid[])',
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
    v_oid:=to_regprocedure(v_signature);
    if v_oid is null then raise exception 'missing_function: %',v_signature; end if;
    v_definition:=pg_get_functiondef(v_oid);
    if position('private.has_active_auth_session()' in v_definition)=0 then
      raise exception 'active_session_guard_missing: %',v_signature;
    end if;
    if not exists(select 1 from pg_proc p where p.oid=v_oid and p.prosecdef and 'search_path=""'=any(p.proconfig)) then
      raise exception 'security_definer_or_empty_search_path_missing: %',v_signature;
    end if;
    if has_function_privilege('anon',v_oid,'execute') then
      raise exception 'anon_execute_unexpected: %',v_signature;
    end if;
    if not has_function_privilege('authenticated',v_oid,'execute') then
      raise exception 'authenticated_execute_missing: %',v_signature;
    end if;
  end loop;

  if position('has_permission' in lower(pg_get_functiondef('public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)'::regprocedure)))=0
     or position('can_access_location' in lower(pg_get_functiondef('public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)'::regprocedure)))=0 then
    raise exception 'underlying_inventory_permission_checks_missing';
  end if;
  if position('finances.read' in pg_get_functiondef('public.get_product_costs(uuid)'::regprocedure))=0
     or position('finances.read' in pg_get_functiondef('public.get_sales_financial_rows(uuid,uuid)'::regprocedure))=0 then
    raise exception 'financial_read_permission_checks_missing';
  end if;
end;
$test$;
select 'Commerce and finance active-session safeguards verified' as result;