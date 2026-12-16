-- Read-only assertions for multi-establishment financial reporting.
do $$
declare
  v_proc regprocedure := 'public.get_finance_report_summary(uuid,uuid,date,date)'::regprocedure;
  v_helper regprocedure := 'private.get_finance_report_summary_internal(uuid,uuid,date,date)'::regprocedure;
  v_definition text;
begin
  v_definition := pg_get_functiondef(v_helper);
  if (select prosecdef from pg_proc where oid=v_proc)
     or not ((select proconfig from pg_proc where oid=v_proc) @> array['search_path=""']) then
    raise exception 'finance_report_public_wrapper_security_configuration_invalid';
  end if;
  if not (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid=v_helper) then
    raise exception 'finance_report_private_helper_security_configuration_invalid';
  end if;
  if position('p_location_id is null' in v_definition)=0
     or position('private.can_access_location(l.id)' in v_definition)=0
     or position('accessible_locations' in v_definition)=0 then
    raise exception 'finance_report_multi_location_access_filter_missing';
  end if;
  if has_function_privilege('anon',v_proc,'EXECUTE')
     or has_function_privilege('anon',v_helper,'EXECUTE')
     or not has_function_privilege('authenticated',v_proc,'EXECUTE')
     or not has_function_privilege('authenticated',v_helper,'EXECUTE') then
    raise exception 'finance_report_rpc_grants_invalid';
  end if;
end
$$;
select 'Multi-establishment finance report access checks verified' as result;
