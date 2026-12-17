-- career.read is a personal permission; only career.manage may read colleagues' histories.
drop policy if exists employee_career_history_read_authorized on public.employee_career_history;
create policy employee_career_history_read_authorized
on public.employee_career_history for select to authenticated
using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(organization_id,'career.manage') and private.can_access_location(location_id))
 or exists (
   select 1 from public.employee_career_shares s
   where s.employee_user_id=employee_career_history.employee_user_id
     and s.revoked_at is null and s.expires_at>now()
     and private.has_permission(s.target_organization_id,'career.employer.read')
 )
);
