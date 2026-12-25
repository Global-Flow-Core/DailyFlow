create or replace function private.has_active_career_share(p_employee_id uuid,p_source_organization_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$
 select exists(
  select 1 from public.employees e
  join public.employee_career_shares s on s.employee_user_id=e.user_id
  where e.id=p_employee_id and e.organization_id=p_source_organization_id
    and s.revoked_at is null and s.expires_at>now()
    and private.has_permission(s.target_organization_id,'career.employer.read')
 );
$function$;
revoke all on function private.has_active_career_share(uuid,uuid) from public,anon;
grant execute on function private.has_active_career_share(uuid,uuid) to authenticated,service_role;
drop policy if exists employee_reviews_read_authorized on public.employee_reviews;
create policy employee_reviews_read_authorized on public.employee_reviews
for select to authenticated using (
 exists(select 1 from public.employees e where e.id=employee_reviews.employee_id
   and e.organization_id=employee_reviews.organization_id and e.user_id=(select auth.uid()))
 or (private.has_permission(organization_id,'reviews.read') and private.can_access_location(location_id))
 or private.has_active_career_share(employee_id,organization_id)
);
