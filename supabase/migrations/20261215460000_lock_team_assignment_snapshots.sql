-- Defense in depth: no client role may read team assignment snapshots.
begin;
create policy goal_team_assignment_members_deny_client_read
 on public.goal_team_assignment_members
 for select to authenticated using (false);
commit;
