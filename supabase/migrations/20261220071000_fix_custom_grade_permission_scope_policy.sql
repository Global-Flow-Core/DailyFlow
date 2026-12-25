-- Qualify both sides so the child permission row is matched to its own organization.
drop policy if exists organization_custom_role_permissions_owner_all on public.organization_custom_role_permissions;
create policy organization_custom_role_permissions_owner_all
  on public.organization_custom_role_permissions
  for all to authenticated
  using (
    private.is_org_owner(organization_id)
    and exists (
      select 1
      from public.organization_custom_roles r
      where r.id = organization_custom_role_permissions.custom_role_id
        and r.organization_id = organization_custom_role_permissions.organization_id
    )
  )
  with check (
    private.is_org_owner(organization_id)
    and exists (
      select 1
      from public.organization_custom_roles r
      where r.id = organization_custom_role_permissions.custom_role_id
        and r.organization_id = organization_custom_role_permissions.organization_id
        and r.is_active = true
    )
  );