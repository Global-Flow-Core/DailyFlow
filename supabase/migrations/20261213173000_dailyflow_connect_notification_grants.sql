-- Restrict notification updates to the read marker only.
begin;
revoke update on public.communication_notifications from authenticated;
grant update (read_at) on public.communication_notifications to authenticated;
commit;
