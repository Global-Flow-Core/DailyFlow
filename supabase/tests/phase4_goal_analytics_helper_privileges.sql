-- Internal goal analytics helpers must not be directly executable by API roles.
do $$
declare
  v_expected text[] := array[
    'get_goal_location_comparison_period_internal',
    'get_goal_performance_history_internal',
    'get_goal_reward_leaderboard_internal',
    'get_goal_team_performance_period_internal',
    'get_goal_team_reward_leaderboard_internal'
  ];
  v_count integer;
begin
  select count(*) into v_count
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname=any(v_expected)
    and not has_function_privilege('anon',p.oid,'EXECUTE')
    and not has_function_privilege('authenticated',p.oid,'EXECUTE');
  if v_count<>cardinality(v_expected) then
    raise exception 'Expected % inaccessible internal helpers, found %',cardinality(v_expected),v_count;
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.get_goal_location_comparison_period(uuid,date,date)'::regprocedure,
    'public.get_goal_performance_history(uuid,uuid,uuid,date,date)'::regprocedure,
    'public.get_goal_reward_leaderboard(uuid,date,date,integer)'::regprocedure,
    'public.get_goal_team_performance_period(uuid,uuid,date,date,integer)'::regprocedure,
    'public.get_goal_team_reward_leaderboard(uuid,date,date,integer)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 5 then
    raise exception 'public_goal_analytics_wrappers_must_be_secure_definers';
  end if;
  if not has_function_privilege('authenticated','public.get_goal_location_comparison_period(uuid,date,date)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_performance_history(uuid,uuid,uuid,date,date)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_reward_leaderboard(uuid,date,date,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_team_performance_period(uuid,uuid,date,date,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_team_reward_leaderboard(uuid,date,date,integer)','EXECUTE')
  then raise exception 'Authorized public goal analytics wrappers lost EXECUTE'; end if;
  if not has_function_privilege('authenticated','private.is_communication_space_member(uuid,uuid)','EXECUTE') then
    raise exception 'Communication membership helper must remain executable for RLS policies'; end if;
end;
$$;
select 'Private goal analytics helper privileges and RLS dependency verified' as result;
