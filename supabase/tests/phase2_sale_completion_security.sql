-- Verification read-only for Phase 2F.
-- Run after applying the atomic sale completion, payment, direct-write revocation,
-- and legacy RPC revocation migrations. No business rows are inserted or modified.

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
     or has_function_privilege('anon', 'public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.refund_completed_sale(uuid,uuid,uuid,text,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text)', 'EXECUTE') then
    raise exception 'anon_must_not_execute_sale_rpcs';
  end if;

  if not has_function_privilege('authenticated', 'public.create_sale_draft(uuid,uuid,uuid,text,jsonb)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.complete_sale(uuid,uuid,uuid,bigint,text,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.refund_completed_sale(uuid,uuid,uuid,text,text,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text)', 'EXECUTE') then
    raise exception 'authenticated_sale_rpc_grants_missing';
  end if;

  if (select prosecdef or not (proconfig @> array['search_path=""']) from pg_proc where oid='public.refund_completed_sale(uuid,uuid,uuid,text,text,text)'::regprocedure) then
    raise exception 'sale_refund_public_wrapper_security_invalid';
  end if;
  if not (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text)'::regprocedure) then
    raise exception 'sale_refund_private_helper_security_invalid';
  end if;
  if position('sales.update' in pg_get_functiondef('private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text)'::regprocedure))=0
     or position('finances.read' in pg_get_functiondef('private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text)'::regprocedure))=0 then
    raise exception 'sale_refund_permission_checks_missing';
  end if;

  if has_function_privilege('anon', 'public.complete_sale(uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.complete_sale(uuid)', 'EXECUTE') then
    raise exception 'legacy_sale_rpc_must_not_be_client_executable';
  end if;

  if has_table_privilege('authenticated', 'public.sales', 'INSERT')
     or has_table_privilege('authenticated', 'public.sales', 'UPDATE')
     or has_table_privilege('authenticated', 'public.sale_items', 'INSERT')
     or has_table_privilege('authenticated', 'public.sale_items', 'UPDATE')
     or has_table_privilege('authenticated', 'public.sale_items', 'DELETE')
     or has_table_privilege('authenticated', 'public.sale_payments', 'INSERT') then
    raise exception 'direct_sale_table_write_must_be_revoked';
  end if;

  if not has_column_privilege('authenticated', 'public.sales', 'id', 'SELECT')
     or not has_column_privilege('authenticated', 'public.sales', 'status', 'SELECT')
     or not has_column_privilege('authenticated', 'public.sale_items', 'id', 'SELECT')
     or not has_column_privilege('authenticated', 'public.sale_items', 'quantity', 'SELECT')
     or not has_column_privilege('authenticated', 'public.sale_payments', 'status', 'SELECT') then
    raise exception 'authenticated_operational_sale_read_grants_missing';
  end if;

  if has_column_privilege('authenticated', 'public.sales', 'total_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'paid_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sale_items', 'unit_price_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sale_items', 'line_total_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sale_payments', 'amount_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sale_payments', 'payment_method', 'SELECT') then
    raise exception 'sensitive_sale_financial_columns_must_remain_restricted';
  end if;
end
$$;

select 'Phase 2F security grants verified' as result;
