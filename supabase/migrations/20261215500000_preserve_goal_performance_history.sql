-- Preserve historical goal snapshots after a goal is deleted and refresh the daily point throughout the day.
begin;

alter table public.goal_performance_snapshots
  drop constraint if exists goal_performance_snapshots_goal_fk;

select cron.unschedule(jobid)
from cron.job
where jobname='dailyflow-goal-performance-snapshots';

select cron.schedule(
  'dailyflow-goal-performance-snapshots',
  '15 * * * *',
  $job$select private.capture_goal_performance_snapshots();$job$
);

commit;
