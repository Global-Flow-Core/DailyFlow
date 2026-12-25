-- Allow a recruiting employer to read prior employee evaluations only
-- when the employee has explicitly shared their career profile with that org.
drop policy if exists employee_reviews_read_shared_career on public.employee_reviews;
create policy employee_reviews_read_shared_career
on public.employee_reviews
for select
to authenticated
using (
  exists (
    select 1
    from public.employees e
    join public.employee_career_shares s
      on s.employee_user_id = e.user_id
    where e.id = employee_reviews.employee_id
      and e.organization_id = employee_reviews.organization_id
      and e.user_id is not null
      and s.revoked_at is null
      and s.expires_at > now()
      and private.has_permission(s.target_organization_id, 'career.employer.read')
  )
);
