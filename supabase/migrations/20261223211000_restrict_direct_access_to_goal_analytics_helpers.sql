-- Internal goal analytics helpers are callable only through their authorized public wrappers.
-- Keep is_communication_space_member executable because RLS policies call it directly.
revoke all on function private.get_goal_location_comparison_period_internal(uuid,date,date) from public,anon,authenticated;
revoke all on function private.get_goal_performance_history_internal(uuid,uuid,uuid,date,date) from public,anon,authenticated;
revoke all on function private.get_goal_reward_leaderboard_internal(uuid,date,date,integer) from public,anon,authenticated;
revoke all on function private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer) from public,anon,authenticated;
revoke all on function private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer) from public,anon,authenticated;
