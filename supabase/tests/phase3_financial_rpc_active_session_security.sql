do $$
declare
  v_guarded_count integer;
  v_expected_count constant integer := 4;
begin
  select count(*) into v_guarded_count
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public'
    and p.proname in (
      'create_expense',
      'create_other_revenue',
      'record_sale_payment',
      'create_platform_subscription_promotion'
    )
    and position('private.has_active_auth_session()' in pg_get_functiondef(p.oid)) > 0;

  if v_guarded_count <> v_expected_count then
    raise exception 'Expected % session-protected financial/billing RPCs, found %',
      v_expected_count, v_guarded_count;
  end if;

  if has_function_privilege('anon','private.has_active_auth_session()','EXECUTE')
     or has_function_privilege('authenticated','private.has_active_auth_session()','EXECUTE') then
    raise exception 'Session validator must not be directly executable by client roles';
  end if;
end;
$$;
