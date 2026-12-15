-- Read-only security assertions for DailyFlow Phase 3C budgets.
do $$
begin
  if to_regclass('public.budget_audit_budget_fk_idx') is null
     or to_regclass('public.budget_audit_actor_id_idx') is null then
    raise exception 'budget_audit_foreign_key_indexes_missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.budgets'::regclass) then
    raise exception 'budgets_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.budgets','INSERT')
     or has_table_privilege('authenticated','public.budgets','UPDATE')
     or has_table_privilege('authenticated','public.budgets','DELETE') then
    raise exception 'direct_budget_writes_must_be_revoked';
  end if;
  if not has_table_privilege('authenticated','public.budgets','SELECT')
     or not has_table_privilege('authenticated','public.budget_actuals','SELECT') then
    raise exception 'budget_read_grants_missing';
  end if;
  if has_function_privilege('anon','public.create_budget(uuid,uuid,text,bigint,text,date,date,text)','EXECUTE') then
    raise exception 'anon_must_not_execute_create_budget';
  end if;
  if not has_function_privilege('authenticated','public.create_budget(uuid,uuid,text,bigint,text,date,date,text)','EXECUTE') then
    raise exception 'authenticated_budget_rpc_grant_missing';
  end if;
  if not (select prosecdef from pg_proc where oid='public.create_budget(uuid,uuid,text,bigint,text,date,date,text)'::regprocedure) then
    raise exception 'budget_rpc_must_be_security_definer';
  end if;
  if not ((select proconfig from pg_proc where oid='public.create_budget(uuid,uuid,text,bigint,text,date,date,text)'::regprocedure) @> array['search_path=""']) then
    raise exception 'budget_rpc_search_path_not_hardened';
  end if;
  if not ((select reloptions from pg_class where oid='public.budget_actuals'::regclass) @> array['security_invoker=true']) then
    raise exception 'budget_actuals_view_must_be_security_invoker';
  end if;
  if has_function_privilege('anon','public.archive_budget(uuid,uuid,uuid)','EXECUTE') then
    raise exception 'anon_must_not_execute_archive_budget';
  end if;
  if not has_function_privilege('authenticated','public.archive_budget(uuid,uuid,uuid)','EXECUTE') then
    raise exception 'authenticated_archive_budget_rpc_grant_missing';
  end if;
  if not (select prosecdef from pg_proc where oid='public.archive_budget(uuid,uuid,uuid)'::regprocedure) then
    raise exception 'archive_budget_rpc_must_be_security_definer';
  end if;
  if not ((select proconfig from pg_proc where oid='public.archive_budget(uuid,uuid,uuid)'::regprocedure) @> array['search_path=""']) then
    raise exception 'archive_budget_rpc_search_path_not_hardened';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.budget_audit_events'::regclass) then
    raise exception 'budget_audit_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.budget_audit_events','INSERT')
     or has_table_privilege('authenticated','public.budget_audit_events','UPDATE')
     or has_table_privilege('authenticated','public.budget_audit_events','DELETE') then
    raise exception 'budget_audit_direct_writes_must_be_revoked';
  end if;
  if not has_table_privilege('authenticated','public.budget_audit_events','SELECT') then
    raise exception 'budget_audit_read_grant_missing';
  end if;
  if has_function_privilege('anon','public.update_budget_target(uuid,uuid,uuid,bigint,text)','EXECUTE') then
    raise exception 'anon_must_not_execute_update_budget_target';
  end if;
  if not has_function_privilege('authenticated','public.update_budget_target(uuid,uuid,uuid,bigint,text)','EXECUTE') then
    raise exception 'authenticated_update_budget_target_grant_missing';
  end if;
  if not (select prosecdef from pg_proc where oid='public.update_budget_target(uuid,uuid,uuid,bigint,text)'::regprocedure) then
    raise exception 'update_budget_target_must_be_security_definer';
  end if;
  if not ((select proconfig from pg_proc where oid='public.update_budget_target(uuid,uuid,uuid,bigint,text)'::regprocedure) @> array['search_path=""']) then
    raise exception 'update_budget_target_search_path_not_hardened';
  end if;
end
$$;
select 'Phase 3 budget RLS, archive and audited update RPC grants verified' as result;
