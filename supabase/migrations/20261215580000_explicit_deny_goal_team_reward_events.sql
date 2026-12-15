begin;
create policy goal_team_reward_events_explicit_deny
on public.goal_team_reward_events
for all to authenticated
using (false)
with check (false);
commit;