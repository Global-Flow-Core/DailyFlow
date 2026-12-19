-- Defer employer access to employee career profiles until DailyFlow Talent is released.
-- Employees retain access to their own career history, reviews and disputes.
drop policy if exists employee_career_history_read_authorized on public.employee_career_history;
create policy employee_career_history_read_authorized
on public.employee_career_history
for select to authenticated
using (employee_user_id = (select auth.uid()));

drop policy if exists employee_career_shares_read_authorized on public.employee_career_shares;
create policy employee_career_shares_read_authorized
on public.employee_career_shares
for select to authenticated
using (employee_user_id = (select auth.uid()));

drop policy if exists employee_review_disputes_read_authorized on public.employee_review_disputes;
create policy employee_review_disputes_read_authorized
on public.employee_review_disputes
for select to authenticated
using (
  employee_user_id = (select auth.uid())
  or (
    private.has_permission(organization_id, 'career.manage')
    and private.can_access_location(location_id)
  )
);

drop policy if exists employee_reviews_read_authorized on public.employee_reviews;
create policy employee_reviews_read_authorized
on public.employee_reviews
for select to authenticated
using (
  exists (
    select 1
    from public.employees e
    where e.id = employee_reviews.employee_id
      and e.organization_id = employee_reviews.organization_id
      and e.user_id = (select auth.uid())
  )
  or (
    private.has_permission(organization_id, 'reviews.read')
    and private.can_access_location(location_id)
  )
);

-- The profile-sharing endpoint is intentionally unavailable until Talent.
revoke all on function public.share_employee_career_profile(uuid, integer) from public, anon, authenticated;
revoke all on function private.share_employee_career_profile_internal(uuid, integer) from public, anon, authenticated;
