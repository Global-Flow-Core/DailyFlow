-- Verify anonymous feedback is accepted only through the rate-limited server action.
do $$
begin
  if has_function_privilege('anon',
    'public.submit_customer_feedback(uuid,uuid,text,text,integer,text,text,text)', 'EXECUTE')
     or has_function_privilege('authenticated',
    'public.submit_customer_feedback(uuid,uuid,text,text,integer,text,text,text)', 'EXECUTE')
     or not has_function_privilege('service_role',
    'public.submit_customer_feedback(uuid,uuid,text,text,integer,text,text,text)', 'EXECUTE') then
    raise exception 'customer_feedback_submission_rpc_grants_invalid';
  end if;

  if has_function_privilege('anon',
    'public.consume_customer_feedback_rate_limit(text)', 'EXECUTE')
     or has_function_privilege('authenticated',
    'public.consume_customer_feedback_rate_limit(text)', 'EXECUTE')
     or not has_function_privilege('service_role',
    'public.consume_customer_feedback_rate_limit(text)', 'EXECUTE') then
    raise exception 'customer_feedback_rate_limit_rpc_grants_invalid';
  end if;

  if not has_function_privilege('anon',
    'public.get_public_feedback_form(uuid)', 'EXECUTE') then
    raise exception 'public_feedback_form_must_remain_readable';
  end if;

  if not (select prosecdef from pg_proc
      where oid='public.submit_customer_feedback(uuid,uuid,text,text,integer,text,text,text)'::regprocedure)
     or not ((select proconfig from pg_proc
      where oid='public.submit_customer_feedback(uuid,uuid,text,text,integer,text,text,text)'::regprocedure)
      @> array['search_path=""']) then
    raise exception 'customer_feedback_submission_rpc_security_configuration_invalid';
  end if;

  if has_table_privilege('anon','public.customer_feedback','INSERT')
     or has_table_privilege('authenticated','public.customer_feedback','INSERT') then
    raise exception 'customer_feedback_direct_insert_must_remain_revoked';
  end if;
end
$$;

select 'Public customer feedback is restricted to the server-side rate-limited flow' as result;
