DROP POLICY IF EXISTS "members can read their location assignments" ON public.member_locations;

CREATE POLICY "members can read their location assignments"
ON public.member_locations
FOR SELECT
TO authenticated
USING (
  private.has_active_auth_session()
  AND (
    private.can_manage_org(organization_id)
    OR EXISTS (
      SELECT 1
      FROM public.organization_members m
      WHERE m.id = member_locations.member_id
        AND m.user_id = (SELECT auth.uid())
        AND m.status = 'active'
        AND m.organization_id = member_locations.organization_id
    )
  )
);
