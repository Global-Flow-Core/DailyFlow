begin;
alter function public.get_goal_reward_leaderboard(uuid,date,date,integer) set schema private;
alter function private.get_goal_reward_leaderboard(uuid,date,date,integer) rename to get_goal_reward_leaderboard_internal;
revoke all on function private.get_goal_reward_leaderboard_internal(uuid,date,date,integer) from public,anon,authenticated;
grant execute on function private.get_goal_reward_leaderboard_internal(uuid,date,date,integer) to authenticated,service_role;
create function public.get_goal_reward_leaderboard(p_organization_id uuid,p_from_date date,p_to_date date,p_limit integer default 10)
returns table(user_id uuid,email text,points bigint,rewards bigint,completed_goals bigint)
language sql stable security invoker set search_path=''
as $function$
 select * from private.get_goal_reward_leaderboard_internal(p_organization_id,p_from_date,p_to_date,p_limit);
$function$;
revoke all on function public.get_goal_reward_leaderboard(uuid,date,date,integer) from public,anon;
grant execute on function public.get_goal_reward_leaderboard(uuid,date,date,integer) to authenticated,service_role;

alter function public.get_goal_team_reward_leaderboard(uuid,date,date,integer) set schema private;
alter function private.get_goal_team_reward_leaderboard(uuid,date,date,integer) rename to get_goal_team_reward_leaderboard_internal;
revoke all on function private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer) from public,anon,authenticated;
grant execute on function private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer) to authenticated,service_role;
create function public.get_goal_team_reward_leaderboard(p_organization_id uuid,p_from_date date,p_to_date date,p_limit integer default 10)
returns table(team_id uuid,team_name text,points bigint,rewards bigint,completed_goals bigint)
language sql stable security invoker set search_path=''
as $function$
 select * from private.get_goal_team_reward_leaderboard_internal(p_organization_id,p_from_date,p_to_date,p_limit);
$function$;
revoke all on function public.get_goal_team_reward_leaderboard(uuid,date,date,integer) from public,anon;
grant execute on function public.get_goal_team_reward_leaderboard(uuid,date,date,integer) to authenticated,service_role;
commit;