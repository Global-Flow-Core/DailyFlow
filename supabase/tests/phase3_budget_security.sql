-- Read-only security assertions for DailyFlow Phase 3C budgets.
do $$
declare
  v_create_wrapper regprocedure := 'public.create_budget(uuid,uuid,text,bigint,text,date,date,text)'::regprocedure;
  v_create_helper regprocedure := 'private.create_budget_internal(uuid,uuid,text,bigint,text,date,date,text)'::regprocedure;
  v_archive_wrapper regprocedure := 'public.archive_budget(uuid,uuid,uuid)'::regprocedure;
  v_archive_helper regprocedure := 'private.archive_budget_internal(uuid,uuid,uuid)'::regprocedure;
  v_update_wrapper regprocedure := 'public.update_budget_target(uuid,uuid,uuid,bigint,text)'::regprocedure;
  v_update_helper regprocedure := 'private.update_budget_target_internal(uuid,uuid,uuid,bigint,text)'::regprocedure;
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
  if not ((select reloptions from pg_class where oid='public.budget_actuals'::regclass) @> array['security_invoker=true']) then
    raise exception 'budget_actuals_view_must_be_security_invoker';
  end if;

  if has_function_privilege('anon',v_create_wrapper,'EXECUTE')
     or has_function_privilege('anon',v_create_helper,'EXECUTE')
     or not has_function_privilege('authenticated',v_create_wrapper,'EXECUTE')
     or not has_function_privilege('authenticated',v_create_helper,'EXECUTE') then
    raise exception 'budget_create_rpc_grants_invalid';
  end if;
  if (select prosecdef from pg_proc where oid=v_create_wrapper)
     or not (select proconfig @> array['search_path=""'] from pg_proc where oid=v_create_wrapper)
     or not (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid=v_create_helper)
     or position('private.create_budget_internal' in pg_get_functiondef(v_create_wrapper))=0 then
    raise exception 'budget_create_wrapper_or_helper_security_invalid';
  end if;

  if has_function_privilege('anon',v_archive_wrapper,'EXECUTE')
     or has_function_privilege('anon',v_archive_helper,'EXECUTE')
     or not has_function_privilege('authenticated',v_archive_wrapper,'EXECUTE')
     or not has_function_privilege('authenticated',v_archive_helper,'EXECUTE') then
    raise exception 'budget_archive_rpc_grants_invalid';
  end if;
  if (select prosecdef from pg_proc where oid=v_archive_wrapper)
     or not (select proconfig @> array['search_path=""'] from pg_proc where oid=v_archive_wrapper)
     or not (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid=v_archive_helper)
     or position('private.archive_budget_internal' in pg_get_functiondef(v_archive_wrapper))=0 then
    raise exception 'budget_archive_wrapper_or_helper_security_invalid';
  end if;

  if has_function_privilege('anon',v_update_wrapper,'EXECUTE')
     or has_function_privilege('anon',v_update_helper,'EXECUTE')
     or not has_function_privilege('authenticated',v_update_wrapper,'EXECUTE')
     or not has_function_privilege('authenticated',v_update_helper,'EXECUTE') then
    raise exception 'budget_update_rpc_grants_invalid';
  end if;
  if (select prosecdef from pg_proc where oid=v_update_wrapper)
     or not (select proconfig @> array['search_path=""'] from pg_proc where oid=v_update_wrapper)
     or not (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid=v_update_helper)
     or position('private.update_budget_target_internal' in pg_get_functiondef(v_update_wrapper))=0
     or position('public.budget_audit_events' in pg_get_functiondef(v_update_helper))=0
     or position('private.has_permission' in pg_get_functiondef(v_create_helper))=0
     or position('private.can_access_location' in pg_get_functiondef(v_create_helper))=0
     or position('private.has_permission' in pg_get_functiondef(v_archive_helper))=0
     or position('private.can_access_location' in pg_get_functiondef(v_archive_helper))=0
     or position('private.has_permission' in pg_get_functiondef(v_update_helper))=0
     or position('private.can_access_location' in pg_get_functiondef(v_update_helper))=0 then
    raise exception 'budget_update_wrapper_or_helper_security_invalid';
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
end
$$;
select 'Phase 3 budget RLS, invoker wrappers, private helpers, archive and audited updates verified' as result;
