-- Run reminder delivery every minute inside Supabase Postgres.
begin;

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

do $schedule$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'dailyflow-calendar-reminders'
  limit 1;

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'dailyflow-calendar-reminders',
    '* * * * *',
    'select public.process_calendar_reminders();'
  );
end;
$schedule$;

commit;
