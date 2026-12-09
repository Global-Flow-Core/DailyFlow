-- Read-only assertions for multi-establishment financial reporting.
do $$
declare
  v_proc regprocedure := 'public.get_finance_report_summary(uuid,uuid,date,date)'::regprocedure;
  v_definition text;
begin
  v_definition := pg_get_functiondef(v_proc);
  if not (select prosecdef from pg_proc where oid=v_proc)
     or not ((select proconfig from pg_proc where oid=v_proc) @> array['search_path=""']) then
    raise exception 'finance_report_rpc_security_configuration_invalid';
  end if;
  if position('p_location_id is null' in v_definition)=0
     or position('private.can_access_location(l.id)' in v_definition)=0
     or position('accessible_locations' in v_definition)=0 then
    raise exception 'finance_report_multi_location_access_filter_missing';
  end if;
  if has_function_privilege('anon',v_proc,'EXECUTE')
     or not has_function_privilege('authenticated',v_proc,'EXECUTE') then
    raise exception 'finance_report_rpc_grants_invalid';
  end if;
end
$$;
select 'Multi-establishment finance report access checks verified' as result;
