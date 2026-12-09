-- Read-only verification for manual inventory movement RPC access.
-- No business rows are inserted or modified.
do $$
declare
  v_security_definer boolean;
  v_search_path text[];
begin
  if has_function_privilege('anon', 'public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)', 'EXECUTE') then
    raise exception 'internal_inventory_rpc_must_not_be_client_executable';
  end if;

  if has_function_privilege('anon', 'public.record_manual_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)', 'EXECUTE') then
    raise exception 'anon_must_not_execute_manual_inventory_rpc';
  end if;

  if not has_function_privilege('authenticated', 'public.record_manual_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)', 'EXECUTE') then
    raise exception 'authenticated_manual_inventory_rpc_grant_missing';
  end if;

  select p.prosecdef, p.proconfig
    into v_security_definer, v_search_path
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'record_manual_inventory_movement';

  if coalesce(v_security_definer, false) is not true
     or not ('search_path=""' = any(coalesce(v_search_path, array[]::text[]))) then
    raise exception 'manual_inventory_rpc_security_configuration_invalid';
  end if;
end
$$;

select 'Manual inventory RPC grants and security configuration verified' as result;
