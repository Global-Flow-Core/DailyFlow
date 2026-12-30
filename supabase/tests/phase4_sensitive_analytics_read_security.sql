-- Regression test for sensitive communication poll and goal analytics reads.
do $$
declare
  v_public_names text[] := array[
    'get_communication_poll_results',
    'get_goal_campaign_leaderboard',
    'get_goal_leaderboard',
    'get_goal_leaderboard_period',
    'get_organization_goal_leaderboard',
    'get_organization_goal_leaderboard_period'
  ];
  v_private_names text[] := array[
    'get_goal_location_comparison_period_internal',
    'get_goal_performance_history_internal',
    'get_goal_reward_leaderboard_internal',
    'get_goal_team_performance_period_internal',
    'get_goal_team_reward_leaderboard_internal'
  ];
  v_expected integer := cardinality(v_public_names)+cardinality(v_private_names);
  v_guarded integer;
begin
  select count(*) into v_guarded
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where ((n.nspname='public' and p.proname=any(v_public_names))
      or (n.nspname='private' and p.proname=any(v_private_names)))
    and p.prosecdef
    and position('private.has_active_auth_session()' in pg_get_functiondef(p.oid))>0
    and coalesce(array_to_string(p.proconfig,','),'') like '%search_path=%';
  if v_guarded<>v_expected then
    raise exception 'Expected % guarded sensitive reads, found %',v_expected,v_guarded;
  end if;

  if exists(
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where ((n.nspname='public' and p.proname=any(v_public_names))
        or (n.nspname='private' and p.proname=any(v_private_names)))
      and has_function_privilege('anon',p.oid,'EXECUTE')
  ) then raise exception 'A sensitive read function is executable by anon'; end if;

  if not has_function_privilege('authenticated','public.get_communication_poll_results(uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_campaign_leaderboard(uuid,uuid,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_leaderboard(uuid,uuid,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_leaderboard_period(uuid,uuid,date,date,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_organization_goal_leaderboard(uuid,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_organization_goal_leaderboard_period(uuid,date,date,integer)','EXECUTE')
  then raise exception 'Authorized public read RPCs lost authenticated EXECUTE'; end if;

  if exists(
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='private' and p.proname=any(v_private_names)
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
  ) then raise exception 'An internal analytics helper is directly executable by authenticated'; end if;

  if position('private.is_communication_space_member' in pg_get_functiondef('public.get_communication_poll_results(uuid)'::regprocedure))=0 then
    raise exception 'Poll results must retain active space membership and connect permission validation'; end if;

  if position('goals.manage' in pg_get_functiondef('public.get_goal_leaderboard(uuid,uuid,integer)'::regprocedure))=0
     or position('goals.manage' in pg_get_functiondef('public.get_organization_goal_leaderboard(uuid,integer)'::regprocedure))=0
  then raise exception 'Goal leaderboard management permission checks were changed'; end if;

  if has_function_privilege('anon','private.has_active_auth_session()','EXECUTE')
     or has_function_privilege('authenticated','private.has_active_auth_session()','EXECUTE')
  then raise exception 'Session validator must remain inaccessible to client roles'; end if;
end;
$$;
select 'Sensitive poll and goal analytics reads require active sessions and retain permission boundaries' as result;
