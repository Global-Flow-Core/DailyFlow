-- Read-only security assertions for DailyFlow Phase 3A finance entries.
do $$
begin
  if not (select rowsecurity from pg_tables where schemaname='public' and tablename='expenses')
     or not (select rowsecurity from pg_tables where schemaname='public' and tablename='other_revenues') then
    raise exception 'finance_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.expenses','INSERT')
     or has_table_privilege('authenticated','public.expenses','UPDATE')
     or has_table_privilege('authenticated','public.expenses','DELETE')
     or has_table_privilege('authenticated','public.other_revenues','INSERT')
     or has_table_privilege('authenticated','public.other_revenues','UPDATE')
     or has_table_privilege('authenticated','public.other_revenues','DELETE') then
    raise exception 'direct_finance_writes_must_be_revoked';
  end if;
  if not has_table_privilege('authenticated','public.expenses','SELECT')
     or not has_table_privilege('authenticated','public.other_revenues','SELECT') then
    raise exception 'finance_read_grants_missing';
  end if;
  if has_function_privilege('anon','public.create_expense(uuid,uuid,text,text,bigint,text,date,text,text,text)','EXECUTE')
     or has_function_privilege('anon','public.create_other_revenue(uuid,uuid,text,text,bigint,text,date,text,text,text)','EXECUTE') then
    raise exception 'anon_must_not_execute_finance_rpcs';
  end if;
  if not has_function_privilege('authenticated','public.create_expense(uuid,uuid,text,text,bigint,text,date,text,text,text)','EXECUTE')
     or not has_function_privilege('authenticated','public.create_other_revenue(uuid,uuid,text,text,bigint,text,date,text,text,text)','EXECUTE') then
    raise exception 'finance_rpc_grants_missing';
  end if;
end
$$;
select 'Phase 3A finance RLS and RPC grants verified' as result;
