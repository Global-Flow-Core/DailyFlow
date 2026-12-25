CREATE OR REPLACE FUNCTION private.current_platform_admin_level()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN private.has_active_auth_session() THEN (
      SELECT pa.access_level
      FROM public.platform_admins pa
      WHERE pa.user_id = (SELECT auth.uid())
        AND pa.is_active = true
      LIMIT 1
    )
    ELSE NULL
  END;
$function$;
