-- Read-only verification of finance currency and RPC security.
do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public'
    and p.proname in ('create_expense','create_other_revenue')
    and p.prosecdef
    and p.proconfig @> array['search_path=""']
    and position('p_currency <> v_base_currency' in pg_get_functiondef(p.oid)) > 0
    and not has_function_privilege('anon',p.oid,'EXECUTE')
    and has_function_privilege('authenticated',p.oid,'EXECUTE');

  if v_count <> 2 then
    raise exception 'finance_base_currency_rpc_security_invalid';
  end if;
end
$$;
select 'Finance base currency enforcement verified' as result;
