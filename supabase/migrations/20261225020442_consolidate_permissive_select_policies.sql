-- Consolidate overlapping authenticated SELECT policies without changing
-- the underlying owner, member, HR-review, or shared-career access rules.

drop policy if exists employee_reviews_read_authorized on public.employee_reviews;
drop policy if exists employee_reviews_read_shared_career on public.employee_reviews;

create policy employee_reviews_read_authorized
  on public.employee_reviews
  for select to authenticated
  using (
    (
      exists (
        select 1
        from public.employees e
        where e.id=employee_reviews.employee_id
          and e.organization_id=employee_reviews.organization_id
          and e.user_id=(select auth.uid())
      )
      and private.is_active_org_member(employee_reviews.organization_id,(select auth.uid()))
      and private.has_permission(employee_reviews.organization_id,'myhr.read')
    )
    or (
      private.has_permission(employee_reviews.organization_id,'reviews.read')
      and private.can_access_location(employee_reviews.location_id)
    )
    or exists (
      select 1
      from public.employees e
      join public.employee_career_shares s on s.employee_user_id=e.user_id
      where e.id=employee_reviews.employee_id
        and e.organization_id=employee_reviews.organization_id
        and e.user_id is not null
        and s.revoked_at is null
        and s.expires_at > now()
        and private.has_permission(s.target_organization_id,'career.employer.read')
    )
  );

drop policy if exists organization_custom_role_permissions_owner_all
  on public.organization_custom_role_permissions;
drop policy if exists organization_custom_role_permissions_member_read
  on public.organization_custom_role_permissions;

create policy organization_custom_role_permissions_read
  on public.organization_custom_role_permissions
  for select to authenticated
  using (
    (
      private.is_org_owner(organization_id)
      and exists (
        select 1
        from public.organization_custom_roles r
        where r.id=organization_custom_role_permissions.custom_role_id
          and r.organization_id=organization_custom_role_permissions.organization_id
      )
    )
    or exists (
      select 1
      from public.organization_members m
      where m.organization_id=organization_custom_role_permissions.organization_id
        and m.user_id=(select auth.uid())
        and m.status='active'
    )
  );

create policy organization_custom_role_permissions_owner_insert
  on public.organization_custom_role_permissions
  for insert to authenticated
  with check (
    private.is_org_owner(organization_id)
    and exists (
      select 1
      from public.organization_custom_roles r
      where r.id=organization_custom_role_permissions.custom_role_id
        and r.organization_id=organization_custom_role_permissions.organization_id
        and r.is_active=true
    )
  );

create policy organization_custom_role_permissions_owner_update
  on public.organization_custom_role_permissions
  for update to authenticated
  using (
    private.is_org_owner(organization_id)
    and exists (
      select 1
      from public.organization_custom_roles r
      where r.id=organization_custom_role_permissions.custom_role_id
        and r.organization_id=organization_custom_role_permissions.organization_id
    )
  )
  with check (
    private.is_org_owner(organization_id)
    and exists (
      select 1
      from public.organization_custom_roles r
      where r.id=organization_custom_role_permissions.custom_role_id
        and r.organization_id=organization_custom_role_permissions.organization_id
        and r.is_active=true
    )
  );

create policy organization_custom_role_permissions_owner_delete
  on public.organization_custom_role_permissions
  for delete to authenticated
  using (
    private.is_org_owner(organization_id)
    and exists (
      select 1
      from public.organization_custom_roles r
      where r.id=organization_custom_role_permissions.custom_role_id
        and r.organization_id=organization_custom_role_permissions.organization_id
    )
  );

drop policy if exists organization_custom_roles_owner_all
  on public.organization_custom_roles;
drop policy if exists organization_custom_roles_member_read
  on public.organization_custom_roles;

create policy organization_custom_roles_read
  on public.organization_custom_roles
  for select to authenticated
  using (
    private.is_org_owner(organization_id)
    or exists (
      select 1
      from public.organization_members m
      where m.organization_id=organization_custom_roles.organization_id
        and m.user_id=(select auth.uid())
        and m.status='active'
    )
  );

create policy organization_custom_roles_owner_insert
  on public.organization_custom_roles
  for insert to authenticated
  with check (private.is_org_owner(organization_id));

create policy organization_custom_roles_owner_update
  on public.organization_custom_roles
  for update to authenticated
  using (private.is_org_owner(organization_id))
  with check (private.is_org_owner(organization_id));

create policy organization_custom_roles_owner_delete
  on public.organization_custom_roles
  for delete to authenticated
  using (private.is_org_owner(organization_id));
