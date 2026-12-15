begin;
alter table public.goal_team_reward_events
  drop constraint if exists goal_team_reward_events_team_assignment_id_fkey;
alter table public.goal_team_reward_events
  drop constraint if exists goal_team_reward_events_team_id_fkey;
-- Keep the team/assignment identifiers and name as immutable snapshots so later
-- team archival or assignment revocation cannot erase earned recognition.
commit;