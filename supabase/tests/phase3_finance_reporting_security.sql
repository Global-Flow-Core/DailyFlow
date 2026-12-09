-- Read-only security assertions for DailyFlow Phase 3E financial reporting.
do $$
declare
  v_proc regprocedure := 'public.get_finance_report_summary(uuid,uuid,date,date)'::regprocedure;
begin
  if has_function_privilege('anon',v_proc,'EXECUTE') then
    raise exception 'anon_must_not_execute_finance_report';
  end if;
  if not has_function_privilege('authenticated',v_proc,'EXECUTE') then
    raise exception 'authenticated_finance_report_grant_missing';
  end if;
  if not (select prosecdef from pg_proc where oid=v_proc) then
    raise exception 'finance_report_must_be_security_definer';
  end if;
  if not ((select proconfig from pg_proc where oid=v_proc) @> array['search_path=""']) then
    raise exception 'finance_report_search_path_not_hardened';
  end if;
  if position('private.has_permission' in pg_get_functiondef(v_proc)) = 0
     or position('private.can_access_location' in pg_get_functiondef(v_proc)) = 0 then
    raise exception 'finance_report_permission_checks_missing';
  end if;
end
$$;
select 'Phase 3E financial reporting RPC security verified' as result;
