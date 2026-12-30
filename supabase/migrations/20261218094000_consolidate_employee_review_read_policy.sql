-- Consolidate employee review visibility into one SELECT policy.
-- This preserves employee self-access, HR access, and explicitly shared career access.
drop policy if exists employee_reviews_shared_career_read on public.employee_reviews;

drop policy if exists employee_reviews_read_authorized on public.employee_reviews;
create policy employee_reviews_read_authorized
on public.employee_reviews
for select
to authenticated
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
  or exists (
    select 1
    from public.employees e
    join public.employee_career_shares s
      on s.employee_user_id = e.user_id
    where e.id = employee_reviews.employee_id
      and e.organization_id = employee_reviews.organization_id
      and s.revoked_at is null
      and s.expires_at > now()
      and private.has_permission(s.target_organization_id, 'career.employer.read')
  )
);
