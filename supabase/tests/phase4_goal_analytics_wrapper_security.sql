-- Public goal analytics wrappers must invoke guarded private helpers without
-- granting API roles direct execution on those helpers.
do $$
declare
  v_org uuid := '00000000-0000-4000-8000-000000000001';
  v_location uuid := '00000000-0000-4000-8000-000000000002';
begin
  begin
    perform * from public.get_goal_location_comparison_period(v_org,current_date-7,current_date);
    raise exception 'location_comparison_wrapper_did_not_reach_session_guard';
  exception when sqlstate '28000' then
    if sqlerrm <> 'active_auth_session_required' then raise; end if;
  end;

  begin
    perform * from public.get_goal_performance_history(v_org,v_location,null,current_date-7,current_date);
    raise exception 'performance_history_wrapper_did_not_reach_session_guard';
  exception when sqlstate '28000' then
    if sqlerrm <> 'active_auth_session_required' then raise; end if;
  end;

  begin
    perform * from public.get_goal_reward_leaderboard(v_org,current_date-7,current_date,10);
    raise exception 'reward_leaderboard_wrapper_did_not_reach_session_guard';
  exception when sqlstate '28000' then
    if sqlerrm <> 'active_auth_session_required' then raise; end if;
  end;

  begin
    perform * from public.get_goal_team_performance_period(v_org,v_location,current_date-7,current_date,10);
    raise exception 'team_performance_wrapper_did_not_reach_session_guard';
  exception when sqlstate '28000' then
    if sqlerrm <> 'active_auth_session_required' then raise; end if;
  end;

  begin
    perform * from public.get_goal_team_reward_leaderboard(v_org,current_date-7,current_date,10);
    raise exception 'team_reward_leaderboard_wrapper_did_not_reach_session_guard';
  exception when sqlstate '28000' then
    if sqlerrm <> 'active_auth_session_required' then raise; end if;
  end;
end;
$$;

select 'Goal analytics public wrappers reach guarded private helpers; direct helper execution stays revoked' as result;
