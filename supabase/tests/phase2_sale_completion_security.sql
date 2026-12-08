-- Verification read-only for Phase 2F.
-- Run in Supabase SQL Editor after applying 20261208110934_atomic_sale_completion_and_payments.sql, 20261208111500_harden_sale_completion.sql, and 20261208060100_revoke_direct_sale_writes_after_rpc_rollout.sql.
-- No business rows are inserted or modified by this script.

do $$
declare
  v_rls_enabled boolean;
begin
  select t.rowsecurity
    into v_rls_enabled
    from pg_tables t
   where t.schemaname = 'public'
     and t.tablename = 'sale_payments';

  if coalesce(v_rls_enabled, false) is not true then
    raise exception 'sale_payments_rls_not_enabled';
  end if;

  if not exists (
    select 1
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname = 'sales'
       and t.tgname = 'sales_validate_completion'
       and not t.tgisinternal
  ) then
    raise exception 'sale_completion_validation_trigger_missing';
  end if;

  if has_function_privilege('anon', 'public.create_sale_draft(uuid,uuid,uuid,text,jsonb)', 'EXECUTE')
     or has_function_privilege('anon', 'public.complete_sale(uuid,uuid,uuid,bigint,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)', 'EXECUTE') then
    raise exception 'anon_must_not_execute_sale_rpcs';
  end if;

  if not has_function_privilege('authenticated', 'public.create_sale_draft(uuid,uuid,uuid,text,jsonb)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.complete_sale(uuid,uuid,uuid,bigint,text,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)', 'EXECUTE') then
    raise exception 'authenticated_sale_rpc_grants_missing';
  end if;

  if has_table_privilege('authenticated', 'public.sales', 'INSERT')
     or has_table_privilege('authenticated', 'public.sales', 'UPDATE')
     or has_table_privilege('authenticated', 'public.sale_items', 'INSERT')
     or has_table_privilege('authenticated', 'public.sale_items', 'UPDATE')
     or has_table_privilege('authenticated', 'public.sale_items', 'DELETE')
     or has_table_privilege('authenticated', 'public.sale_payments', 'INSERT') then
    raise exception 'direct_sale_table_write_must_be_revoked';
  end if;

  if not has_table_privilege('authenticated', 'public.sales', 'SELECT')
     or not has_table_privilege('authenticated', 'public.sale_items', 'SELECT')
     or not has_table_privilege('authenticated', 'public.sale_payments', 'SELECT') then
    raise exception 'authenticated_sale_read_grants_missing';
  end if;
end
$$;

select 'Phase 2F security grants verified' as result;
