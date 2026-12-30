-- DailyFlow Phase 4: scheduled task deadline notifications.
begin;

create table public.task_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  task_id uuid not null references public.tasks(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null check (notification_type in ('task_due_soon','task_overdue')),
  title text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  reminder_day date not null default (timezone('UTC',now()))::date,
  constraint task_notifications_location_same_org_fk
    foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete cascade,
  constraint task_notifications_dedupe unique(task_id,recipient_id,notification_type,reminder_day)
);

create index task_notifications_recipient_unread_idx
  on public.task_notifications(recipient_id,created_at desc)
  where read_at is null;

alter table public.task_notifications enable row level security;
create policy task_notifications_read_own on public.task_notifications
  for select to authenticated
  using (
    recipient_id=(select auth.uid())
    and private.has_permission(organization_id,'tasks.read')
    and private.can_access_location(location_id)
  );
create policy task_notifications_update_own on public.task_notifications
  for update to authenticated
  using (
    recipient_id=(select auth.uid())
    and private.has_permission(organization_id,'tasks.read')
    and private.can_access_location(location_id)
  )
  with check (
    recipient_id=(select auth.uid())
    and private.has_permission(organization_id,'tasks.read')
    and private.can_access_location(location_id)
  );

revoke all on public.task_notifications from public,anon,authenticated;
grant select on public.task_notifications to authenticated;
grant update(read_at) on public.task_notifications to authenticated;

create or replace function public.process_task_deadline_notifications()
returns integer
language plpgsql
security definer
set search_path=''
as $function$
declare v_inserted integer := 0;
begin
  with due_candidates as (
    select t.id task_id,t.organization_id,t.location_id,t.assigned_to recipient_id,
      'task_due_soon'::text notification_type,t.title,
      'Cette tâche arrive à échéance dans les prochaines 24 heures.'::text message,
      (timezone('UTC',now()))::date reminder_day
    from public.tasks t
    where t.status not in ('completed','cancelled')
      and t.due_at > now() and t.due_at <= now()+interval '24 hours'
    union all
    select t.id,t.organization_id,t.location_id,t.assigned_to,
      'task_overdue'::text,t.title,
      'Cette tâche a dépassé son échéance. Pensez à mettre à jour son état.'::text,
      (timezone('UTC',now()))::date
    from public.tasks t
    where t.status not in ('completed','cancelled') and t.due_at <= now()
  ), inserted as (
    insert into public.task_notifications(
      organization_id,location_id,task_id,recipient_id,notification_type,title,message,reminder_day
    )
    select c.organization_id,c.location_id,c.task_id,c.recipient_id,c.notification_type,
      case when c.notification_type='task_overdue' then 'Tâche en retard' else 'Échéance proche' end,
      c.title || ' — ' || c.message,c.reminder_day
    from due_candidates c
    where exists (
      select 1 from public.organization_members m
      where m.organization_id=c.organization_id and m.user_id=c.recipient_id and m.status='active'
    )
    on conflict(task_id,recipient_id,notification_type,reminder_day) do nothing
    returning id
  )
  select count(*) into v_inserted from inserted;
  return v_inserted;
end;
$function$;

revoke all on function public.process_task_deadline_notifications() from public,anon,authenticated;

do $block$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    if not exists(select 1 from cron.job where jobname='dailyflow-task-deadline-notifications') then
      perform cron.schedule(
        'dailyflow-task-deadline-notifications',
        '*/15 * * * *',
        'select public.process_task_deadline_notifications();'
      );
    end if;
  end if;
end;
$block$;

commit;