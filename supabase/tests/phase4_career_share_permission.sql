-- Sharing a career profile must require the user's personal career permission.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef('private.share_employee_career_profile_internal(uuid,integer)'::regprocedure)
    into v_definition;

  if v_definition not like '%career.read%'
     or v_definition not like '%private.has_permission%' then
    raise exception 'career_share_must_require_personal_career_permission';
  end if;

  if not has_function_privilege('anon', 'public.share_employee_career_profile(uuid,integer)', 'EXECUTE')
     and not has_function_privilege('authenticated', 'public.share_employee_career_profile(uuid,integer)', 'EXECUTE') then
    raise exception 'authenticated_share_rpc_not_executable';
  end if;
end $$;
