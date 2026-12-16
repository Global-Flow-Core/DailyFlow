-- Read-only verification for whole-item stock counts and the physical stocktake RPC.
do $$
declare
  v_rls_enabled boolean;
  v_security_definer boolean;
  v_search_path text[];
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sale_items_quantity_whole_positive_check'
      and conrelid = 'public.sale_items'::regclass
  ) then raise exception 'whole_sale_quantity_constraint_missing'; end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'inventory_movements_quantity_delta_whole_check'
      and conrelid = 'public.inventory_movements'::regclass
  ) then raise exception 'whole_inventory_movement_constraint_missing'; end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'inventory_levels_quantity_on_hand_whole_check'
      and conrelid = 'public.inventory_levels'::regclass
  ) then raise exception 'whole_inventory_level_constraint_missing'; end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'inventory_transfers_quantity_whole_positive_check'
      and conrelid = 'public.inventory_transfers'::regclass
  ) then raise exception 'whole_inventory_transfer_constraint_missing'; end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'sale_return_items_quantity_whole_positive_check'
      and conrelid = 'public.sale_return_items'::regclass
      and convalidated
  ) then raise exception 'whole_sale_return_quantity_constraint_missing'; end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'inventory_stocktakes_counted_quantity_whole_nonnegative_check'
      and conrelid = 'public.inventory_stocktakes'::regclass
      and convalidated
  ) then raise exception 'whole_stocktake_count_constraint_missing'; end if;

  select c.relrowsecurity into v_rls_enabled
  from pg_class c where c.oid = 'public.inventory_stocktakes'::regclass;
  if coalesce(v_rls_enabled, false) is not true then
    raise exception 'inventory_stocktakes_rls_not_enabled';
  end if;

  if not has_table_privilege('authenticated', 'public.inventory_stocktakes', 'SELECT')
     or has_table_privilege('authenticated', 'public.inventory_stocktakes', 'INSERT')
     or has_table_privilege('authenticated', 'public.inventory_stocktakes', 'UPDATE')
     or has_table_privilege('authenticated', 'public.inventory_stocktakes', 'DELETE') then
    raise exception 'inventory_stocktakes_privileges_invalid';
  end if;

  if has_function_privilege('anon', 'public.reconcile_inventory_stock(uuid,uuid,uuid,bigint,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.reconcile_inventory_stock(uuid,uuid,uuid,bigint,text)', 'EXECUTE') then
    raise exception 'stocktake_rpc_grants_invalid';
  end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='create_sale_draft'
      and p.prosrc like '%v_quantity<>trunc(v_quantity)%'
  ) then raise exception 'sale_rpc_whole_quantity_validation_missing'; end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='record_inventory_movement'
      and p.prosrc like '%p_quantity_delta <> trunc(p_quantity_delta)%'
  ) then raise exception 'movement_rpc_whole_quantity_validation_missing'; end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='record_supplier_inventory_purchase'
      and p.prosrc like '%p_quantity<>trunc(p_quantity)%'
  ) then raise exception 'purchase_rpc_whole_quantity_validation_missing'; end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='transfer_inventory_between_locations'
      and p.prosrc like '%p_quantity<>trunc(p_quantity)%'
  ) then raise exception 'transfer_rpc_whole_quantity_validation_missing'; end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='complete_sale'
      and p.prosrc like '%stock_requires_reconciliation%'
  ) then raise exception 'sale_stock_reconciliation_guard_missing'; end if;
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='create_goal'
      and p.prosrc like '%p_goal_type=''stock_quantity'' and p_target_value<>trunc(p_target_value)%'
  ) then raise exception 'whole_stock_goal_target_validation_missing'; end if;
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='create_goal_campaign'
      and p.prosrc like '%p_goal_type=''stock_quantity'' and p_target_value<>trunc(p_target_value)%'
  ) then raise exception 'whole_stock_campaign_target_validation_missing'; end if;

  select p.prosecdef, p.proconfig into v_security_definer, v_search_path
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='reconcile_inventory_stock';
  if coalesce(v_security_definer, true) is not false
     or not ('search_path=""' = any(coalesce(v_search_path, array[]::text[]))) then
    raise exception 'stocktake_rpc_must_be_invoker_with_empty_search_path';
  end if;
end
$$;

select 'Whole-item inventory constraints and stocktake security verified' as result;
