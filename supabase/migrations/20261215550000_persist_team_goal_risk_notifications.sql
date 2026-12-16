-- Persist team goal risk alerts in the existing notification centre.
begin;

alter table public.goal_notifications
  drop constraint if exists goal_notifications_notification_type_check;
alter table public.goal_notifications
  add constraint goal_notifications_notification_type_check
  check (notification_type in (
    'goal_assigned','goal_due_soon','goal_overdue','goal_completed',
    'goal_limit_exceeded','goal_team_risk'
  ));

create or replace function private.process_goal_team_risk_notifications()
returns integer
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_goal record;
  v_today date;
  v_expected numeric;
  v_progress numeric;
  v_inserted integer := 0;
  v_count integer := 0;
begin
  for v_goal in
    select g.id,g.organization_id,g.location_id,g.title,g.goal_type,
      g.target_value,g.current_value,g.starts_on,g.due_on,o.timezone
    from public.goals g
    join public.goal_team_assignments ta
      on ta.goal_id=g.id and ta.organization_id=g.organization_id
      and ta.location_id=g.location_id
    join public.organizations o on o.id=g.organization_id
    where g.status='active'
    group by g.id,o.timezone
  loop
    begin
      v_today := (now() at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan'))::date;
    exception when others then
      v_today := (now() at time zone 'Africa/Abidjan')::date;
    end;

    if v_goal.due_on < v_today then
      v_expected := 100;
    elsif v_goal.starts_on > v_today then
      continue;
    else
      v_expected := round(
        greatest(0,least(1,
          (v_today-v_goal.starts_on)::numeric /
          greatest(1,(v_goal.due_on-v_goal.starts_on))
        )) * 100
      );
    end if;

    v_progress := greatest(0,least(100,
      round(coalesce(v_goal.current_value,0) / nullif(v_goal.target_value,0) * 100)
    ));

    if v_goal.due_on < v_today then
      -- An overdue collective objective is a risk regardless of its current progress.
      null;
    elsif v_goal.goal_type='expense_limit' then
      if v_progress-v_expected < 15 then continue; end if;
    else
      if v_expected-v_progress < 15 then continue; end if;
    end if;

    insert into public.goal_notifications(
      organization_id,location_id,recipient_id,goal_id,
      notification_type,title,message
    )
    select distinct
      v_goal.organization_id,v_goal.location_id,tam.user_id,v_goal.id,
      'goal_team_risk',
      case when v_goal.due_on < v_today then 'Objectif collectif en retard'
        else 'Objectif collectif à surveiller' end,
      case when v_goal.due_on < v_today
        then 'L’objectif collectif « ' || v_goal.title || ' » a dépassé son échéance. Consultez le suivi de votre équipe.'
        else 'L’objectif collectif « ' || v_goal.title || ' » risque de ne pas être atteint à temps. Consultez sa progression.'
      end
    from public.goal_team_assignments ta
    join public.goal_team_assignment_members tam on tam.team_assignment_id=ta.id
    join public.organization_members om
      on om.organization_id=ta.organization_id and om.user_id=tam.user_id and om.status='active'
    where ta.organization_id=v_goal.organization_id
      and ta.location_id=v_goal.location_id
      and ta.goal_id=v_goal.id
      and private.member_can_access_location(v_goal.organization_id,tam.user_id,v_goal.location_id)
      and private.member_has_permission(v_goal.organization_id,tam.user_id,'goals.read')
      and (
        v_goal.goal_type not in ('sales_count','sales_revenue')
        or private.member_has_permission(v_goal.organization_id,tam.user_id,'sales.read')
      )
      and (
        v_goal.goal_type not in ('sales_revenue','expense_limit')
        or private.member_has_permission(v_goal.organization_id,tam.user_id,'finance.read')
      )
      and (
        v_goal.goal_type<>'stock_quantity'
        or private.member_has_permission(v_goal.organization_id,tam.user_id,'stock.read')
      )
    on conflict(goal_id,recipient_id,notification_type) do nothing;

    get diagnostics v_count = row_count;
    v_inserted := v_inserted + v_count;
  end loop;

  return v_inserted;
end;
$function$;

revoke all on function private.process_goal_team_risk_notifications() from public,anon,authenticated;
grant execute on function private.process_goal_team_risk_notifications() to service_role;

select cron.unschedule(jobid)
from cron.job
where jobname='dailyflow-team-goal-risk-notifications';

select cron.schedule(
  'dailyflow-team-goal-risk-notifications',
  '15 * * * *',
  $job$select private.process_goal_team_risk_notifications();$job$
);

commit;
