-- Keep goal notification visibility governed by the existing recipient-scoped RLS policy.
-- Realtime publication membership only enables change delivery; it does not bypass RLS.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'goal_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.goal_notifications;
  END IF;
END
$$;
