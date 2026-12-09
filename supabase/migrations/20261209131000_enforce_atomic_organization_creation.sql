-- Keep organization creation atomic: organization, primary location,
-- owner membership, and settings must be created through the SECURITY DEFINER RPC.
DROP POLICY IF EXISTS "authenticated users can create organizations they own"
  ON public.organizations;

REVOKE INSERT ON TABLE public.organizations FROM anon, authenticated;
