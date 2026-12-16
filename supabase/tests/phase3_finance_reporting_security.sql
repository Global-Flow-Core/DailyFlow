-- Read-only security assertions for DailyFlow Phase 3E financial reporting.
do $$
declare
  v_proc regprocedure := 'public.get_finance_report_summary(uuid,uuid,date,date)'::regprocedure;
  v_helper regprocedure := 'private.get_finance_report_summary_internal(uuid,uuid,date,date)'::regprocedure;
  v_wrapper text;
  v_definition text;
  v_result text;
begin
  if has_function_privilege('anon',v_proc,'EXECUTE')
     or has_function_privilege('anon',v_helper,'EXECUTE') then
    raise exception 'anon_must_not_execute_finance_report';
  end if;
  if not has_function_privilege('authenticated',v_proc,'EXECUTE')
     or not has_function_privilege('authenticated',v_helper,'EXECUTE') then
    raise exception 'authenticated_finance_report_grant_missing';
  end if;
  if (select prosecdef from pg_proc where oid=v_proc) then
    raise exception 'public_finance_report_wrapper_must_be_security_invoker';
  end if;
  if not ((select proconfig from pg_proc where oid=v_proc) @> array['search_path=""']) then
    raise exception 'finance_report_wrapper_search_path_not_hardened';
  end if;
  if not (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid=v_helper) then
    raise exception 'private_finance_report_helper_security_configuration_invalid';
  end if;
  v_wrapper := pg_get_functiondef(v_proc);
  v_definition := pg_get_functiondef(v_helper);
  v_result := pg_get_function_result(v_proc);
  if position('private.get_finance_report_summary_internal' in v_wrapper)=0 then
    raise exception 'finance_report_wrapper_helper_call_missing';
  end if;
  if position('invoice_refunds' in v_definition)=0
     or position('refunded_at' in v_definition)=0
     or position('invoice_refunds_minor' in v_result)=0
     or position('invoice_refund_count' in v_result)=0
     or position('sale_returns' in v_definition)=0
     or position('sale_refunds_minor' in v_result)=0
     or position('sale_refund_count' in v_result)=0
     or position('sp.status in(''confirmed'',''refunded'')' in v_definition)=0
     or position('sr.refund_amount_minor>0' in v_definition)=0
     or position('sr.created_at>=v_start' in v_definition)=0
     or position('sr.created_at<v_end' in v_definition)=0 then
    raise exception 'invoice_refunds_missing_from_finance_reporting';
  end if;
  if position('private.has_permission' in v_definition)=0
     or position('finance.read' in v_definition)=0
     or position('finances.read' in v_definition)>0
     or position('private.can_access_location' in v_definition)=0 then
    raise exception 'finance_report_permission_checks_missing_or_invalid';
  end if;
  if position('p_location_id is null' in v_definition)=0
     or position('accessible_locations' in v_definition)=0
     or position('l.is_active' in v_definition)=0 then
    raise exception 'consolidated_report_location_scope_missing';
  end if;
end
$$;
select 'Phase 3E financial reporting invoker wrapper, private helper and multi-location scope verified' as result;
