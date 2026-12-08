-- DailyFlow Phase 1B hardening: foreign-key indexes and owner-transfer protection.
create index invitations_invited_by_idx on public.invitations(invited_by);
create index invitations_role_id_idx on public.invitations(role_id);
create index member_locations_member_org_idx on public.member_locations(member_id, organization_id);
create index member_locations_location_org_idx on public.member_locations(location_id, organization_id);
create index organization_members_role_id_idx on public.organization_members(role_id);
create index role_permissions_permission_id_idx on public.role_permissions(permission_id);

create or replace function private.protect_organization_owner()
returns trigger language plpgsql set search_path = ''
as $$
begin
 if new.owner_user_id is distinct from old.owner_user_id
    and old.owner_user_id is distinct from (select auth.uid()) then
  raise exception 'Only the current organization owner can transfer ownership';
 end if;
 return new;
end;
$$;
revoke all on function private.protect_organization_owner() from public, anon, authenticated;
create trigger organizations_protect_owner
before update of owner_user_id on public.organizations
for each row execute function private.protect_organization_owner();

drop policy if exists "managers can update invitations" on public.invitations;
create policy "managers can update invitations" on public.invitations for update to authenticated
using (private.can_manage_org(organization_id))
with check (private.can_manage_org(organization_id)
 and (role_id <> (select id from public.roles where code='owner') or private.is_org_owner(organization_id)));
