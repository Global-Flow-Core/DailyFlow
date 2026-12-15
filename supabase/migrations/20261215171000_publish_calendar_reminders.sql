-- Publish calendar reminders to Supabase Realtime so active sessions can alert immediately.
begin;

do $migration$
begin
  if not exists (
    select 1
    from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'calendar_notifications'
  ) then
    if not exists (
      select 1 from pg_catalog.pg_publication
      where pubname = 'supabase_realtime'
    ) then
      raise exception 'Supabase Realtime publication is unavailable';
    end if;

    alter publication supabase_realtime
      add table public.calendar_notifications;
  end if;
end;
$migration$;

commit;
