-- Read-only security assertions for DailyFlow Phase 3D-2 quotations.
do $$
declare
  v_table text;
  v_tables text[] := array['quotes','quote_items'];
begin
  foreach v_table in array v_tables loop
    if not (select relrowsecurity from pg_class where oid=to_regclass('public.'||v_table)) then
      raise exception 'quote_rls_missing_on_%',v_table;
    end if;
    if has_table_privilege('authenticated','public.'||v_table,'INSERT')
       or has_table_privilege('authenticated','public.'||v_table,'UPDATE')
       or has_table_privilege('authenticated','public.'||v_table,'DELETE') then
      raise exception 'direct_quote_writes_not_revoked_on_%',v_table;
    end if;
    if not has_table_privilege('authenticated','public.'||v_table,'SELECT') then
      raise exception 'quote_select_grant_missing_on_%',v_table;
    end if;
  end loop;
  if has_function_privilege('anon','public.create_quote(uuid,uuid,uuid,date,date,jsonb,text)','EXECUTE')
     or has_function_privilege('anon','public.update_quote_status(uuid,uuid,uuid,text)','EXECUTE')
     or has_function_privilege('anon','public.convert_quote_to_invoice(uuid,uuid,uuid,date)','EXECUTE') then
    raise exception 'anon_quote_rpc_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.create_quote(uuid,uuid,uuid,date,date,jsonb,text)','EXECUTE')
     or not has_function_privilege('authenticated','public.update_quote_status(uuid,uuid,uuid,text)','EXECUTE')
     or not has_function_privilege('authenticated','public.convert_quote_to_invoice(uuid,uuid,uuid,date)','EXECUTE') then
    raise exception 'authenticated_quote_rpc_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.create_quote(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure,
    'public.update_quote_status(uuid,uuid,uuid,text)'::regprocedure,
    'public.create_quote(uuid,uuid,uuid,date,date,jsonb,text)'::regprocedure,
    'public.update_quote_status(uuid,uuid,uuid,text)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'quote_rpc_security_configuration_invalid';
  end if;
  if (select p.prosecdef or not (p.proconfig @> array['search_path=""']) from pg_proc p where p.oid='public.convert_quote_to_invoice(uuid,uuid,uuid,date)'::regprocedure) then
    raise exception 'quote_conversion_public_wrapper_security_invalid';
  end if;
  if not (select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p where p.oid='private.convert_quote_to_invoice_internal(uuid,uuid,uuid,date)'::regprocedure) then
    raise exception 'quote_conversion_private_helper_security_invalid';
  end if;
  if has_function_privilege('anon','private.convert_quote_to_invoice_internal(uuid,uuid,uuid,date)','EXECUTE')
     or not has_function_privilege('authenticated','private.convert_quote_to_invoice_internal(uuid,uuid,uuid,date)','EXECUTE') then
    raise exception 'quote_conversion_private_helper_grants_invalid';
  end if;
  if position('quote_expired' in pg_get_functiondef('public.update_quote_status(uuid,uuid,uuid,text)'::regprocedure)) = 0 then
    raise exception 'expired_quote_acceptance_guard_missing';
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.quotes'::regclass and conname='quotes_converted_invoice_same_org_fk') then
    raise exception 'quote_conversion_same_org_constraint_missing';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and tablename='quotes' and indexname='quotes_converted_invoice_idx') then
    raise exception 'quote_converted_invoice_index_missing';
  end if;
end
$$;
select 'Phase 3D-2 quote RLS and RPC grants verified' as result;
