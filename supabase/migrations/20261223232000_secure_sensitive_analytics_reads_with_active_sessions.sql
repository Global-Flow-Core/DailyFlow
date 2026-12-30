-- Protect sensitive poll-result and goal-performance reads with the same live-session rule.
-- Existing connect.read/goals.manage, active-membership and location checks are preserved.
do $migration$
declare
  v_target record;
  v_definition text;
  v_updated text;
  v_pos integer;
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
  v_total integer;
  v_changed integer := 0;
begin
  select count(*) into v_total
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where ((n.nspname='public' and p.proname=any(v_public_names))
      or (n.nspname='private' and p.proname=any(v_private_names)))
    and p.prosecdef;
  if v_total<>v_expected then
    raise exception 'Expected exactly % sensitive read functions, found %',v_expected,v_total;
  end if;

  for v_target in
    select p.oid,n.nspname,p.proname,l.lanname
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    join pg_language l on l.oid=p.prolang
    where ((n.nspname='public' and p.proname=any(v_public_names))
        or (n.nspname='private' and p.proname=any(v_private_names)))
      and p.prosecdef
  loop
    if v_target.lanname<>'plpgsql' then
      raise exception 'Unexpected language for %.%',v_target.nspname,v_target.proname;
    end if;
    v_definition:=pg_get_functiondef(v_target.oid);
    if position('private.has_active_auth_session()' in v_definition)>0 then
      raise exception 'Unexpected pre-existing guard; review %.% before migration',v_target.nspname,v_target.proname;
    end if;
    v_pos:=strpos(lower(v_definition),E'\nbegin\n');
    if v_pos=0 then
      raise exception 'Could not locate function body BEGIN for %.%',v_target.nspname,v_target.proname;
    end if;
    v_updated:=substring(v_definition from 1 for v_pos+length(E'\nbegin\n')-1)
      || E'  IF NOT private.has_active_auth_session() THEN\n    RAISE EXCEPTION ''active_auth_session_required'' USING ERRCODE=''28000'';\n  END IF;\n'
      || substring(v_definition from v_pos+length(E'\nbegin\n'));
    execute v_updated;
    v_changed:=v_changed+1;
  end loop;
  if v_changed<>v_expected then
    raise exception 'Expected %, changed %',v_expected,v_changed;
  end if;
end
$migration$;
