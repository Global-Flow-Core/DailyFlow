-- Public goal analytics RPCs are the only API entry points. Their private
-- SECURITY DEFINER helpers remain inaccessible to API roles; the wrappers
-- run as their owner so they can call those helpers, which enforce the live
-- session, organization permission, and location scope themselves.

do $$
declare
  v_signature text;
  v_definition text;
  v_oid regprocedure;
  v_original text := E'LANGUAGE sql\n STABLE\n SET search_path TO';
  v_replacement text := E'LANGUAGE sql\n STABLE\n SECURITY DEFINER\n SET search_path TO';
  v_signatures text[] := array[
    'public.get_goal_location_comparison_period(uuid,date,date)',
    'public.get_goal_performance_history(uuid,uuid,uuid,date,date)',
    'public.get_goal_reward_leaderboard(uuid,date,date,integer)',
    'public.get_goal_team_performance_period(uuid,uuid,date,date,integer)',
    'public.get_goal_team_reward_leaderboard(uuid,date,date,integer)'
  ];
begin
  foreach v_signature in array v_signatures loop
    v_oid := v_signature::regprocedure;
    select pg_get_functiondef(v_oid) into v_definition;

    if position('SECURITY DEFINER' in v_definition) > 0 then
      continue;
    end if;

    if position(v_original in v_definition) = 0 then
      raise exception 'unexpected_goal_analytics_wrapper_definition_%',v_signature;
    end if;

    v_definition := replace(v_definition,v_original,v_replacement);
    execute v_definition;
  end loop;
end;
$$;

revoke all on function public.get_goal_location_comparison_period(uuid,date,date) from public,anon;
revoke all on function public.get_goal_performance_history(uuid,uuid,uuid,date,date) from public,anon;
revoke all on function public.get_goal_reward_leaderboard(uuid,date,date,integer) from public,anon;
revoke all on function public.get_goal_team_performance_period(uuid,uuid,date,date,integer) from public,anon;
revoke all on function public.get_goal_team_reward_leaderboard(uuid,date,date,integer) from public,anon;

grant execute on function public.get_goal_location_comparison_period(uuid,date,date) to authenticated,service_role;
grant execute on function public.get_goal_performance_history(uuid,uuid,uuid,date,date) to authenticated,service_role;
grant execute on function public.get_goal_reward_leaderboard(uuid,date,date,integer) to authenticated,service_role;
grant execute on function public.get_goal_team_performance_period(uuid,uuid,date,date,integer) to authenticated,service_role;
grant execute on function public.get_goal_team_reward_leaderboard(uuid,date,date,integer) to authenticated,service_role;
