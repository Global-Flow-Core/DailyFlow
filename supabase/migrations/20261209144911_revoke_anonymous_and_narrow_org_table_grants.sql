-- Remove unnecessary anonymous grants and narrow organization-management table privileges.
revoke all privileges on all tables in schema public from anon, public;

revoke all privileges on public.invitations, public.organization_members,
  public.organizations, public.locations, public.member_locations,
  public.organization_settings, public.permissions, public.role_permissions, public.roles
from authenticated;

revoke update (name, legal_name, country_code, base_currency, timezone)
  on public.organizations from authenticated;

grant select on public.invitations, public.organization_members,
  public.organizations, public.permissions, public.role_permissions, public.roles
to authenticated;

grant select, insert, update on public.locations, public.member_locations, public.organization_settings
to authenticated;

grant update (name, legal_name, country_code, base_currency, timezone)
  on public.organizations to authenticated;

comment on table public.organizations is
  'Organization metadata. Authenticated users can read it; only approved profile fields are directly updateable under RLS.';
