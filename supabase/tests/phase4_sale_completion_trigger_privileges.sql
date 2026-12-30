do $$
declare
  v_anon_exec boolean;
  v_authenticated_exec boolean;
  v_trigger_count integer;
begin
  select
    has_function_privilege('anon', 'private.validate_sale_completion()', 'EXECUTE'),
    has_function_privilege('authenticated', 'private.validate_sale_completion()', 'EXECUTE')
  into v_anon_exec, v_authenticated_exec;

  select count(*)
  into v_trigger_count
  from pg_trigger
  where tgfoid = 'private.validate_sale_completion()'::regprocedure
    and not tgisinternal;

  if v_anon_exec or v_authenticated_exec then
    raise exception 'Sale completion trigger function must not be directly executable';
  end if;

  if v_trigger_count <> 1 then
    raise exception 'Expected one attached sale validation trigger, found %', v_trigger_count;
  end if;
end;
$$;
