-- Harden organization membership and ownership writes.
-- Memberships must be provisioned by trusted onboarding/invitation workflows,
-- not by arbitrary direct table writes from authenticated clients.
DROP POLICY IF EXISTS "managers can add organization members" ON public.organization_members;
DROP POLICY IF EXISTS "managers can update organization members" ON public.organization_members;
REVOKE INSERT, UPDATE ON TABLE public.organization_members FROM anon, authenticated;

-- Invitation tokens and lifecycle fields must only be managed by a future
-- verified invitation workflow (server-side/RPC), never edited directly.
DROP POLICY IF EXISTS "managers can create invitations" ON public.invitations;
DROP POLICY IF EXISTS "managers can update invitations" ON public.invitations;
REVOKE INSERT, UPDATE ON TABLE public.invitations FROM anon, authenticated;

-- Prevent changing the organization identity, owner, slug, or status through
-- a broad row update. Managers may edit only ordinary business profile fields.
REVOKE UPDATE ON TABLE public.organizations FROM anon, authenticated;
GRANT UPDATE (name, legal_name, country_code, base_currency, timezone)
  ON TABLE public.organizations TO authenticated;
