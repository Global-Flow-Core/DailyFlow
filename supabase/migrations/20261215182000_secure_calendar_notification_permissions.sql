-- Ensure company-calendar reminders follow the effective permissions of each recipient.
begin;

create or replace function private.user_has_permission(
  p_organization_id uuid,
  p_user_id uuid,
  p_permission_code text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    exists (
      select 1
      from public.organizations o
      where o.id = p_organization_id
        and o.owner_user_id = p_user_id
    )
    or exists (
      select 1
      from public.organization_members m
      join public.permissions p on p.code = p_permission_code
      where m.organization_id = p_organization_id
        and m.user_id = p_user_id
        and m.status = 'active'
        and (
          (
            exists (
              select 1
              from public.organization_role_permission_configs c
              where c.organization_id = m.organization_id
                and c.role_id = m.role_id
            )
            and exists (
              select 1
              from public.organization_role_permissions rp
              where rp.organization_id = m.organization_id
                and rp.role_id = m.role_id
                and rp.permission_id = p.id
            )
          )
          or
          (
            not exists (
              select 1
              from public.organization_role_permission_configs c
              where c.organization_id = m.organization_id
                and c.role_id = m.role_id
            )
            and exists (
              select 1
              from public.role_permissions rp
              where rp.role_id = m.role_id
                and rp.permission_id = p.id
            )
          )
        )
    );
$function$;

revoke all on function private.user_has_permission(uuid, uuid, text) from public, anon, authenticated;

drop policy if exists calendar_notifications_recipient_read on public.calendar_notifications;
create policy calendar_notifications_recipient_read
on public.calendar_notifications for select to authenticated
using (
  recipient_id = (select auth.uid())
  and exists (
    select 1
    from public.calendar_events e
    where e.id = calendar_notifications.event_id
      and e.organization_id = calendar_notifications.organization_id
      and (
        (e.visibility = 'company' and private.has_permission(e.organization_id, 'calendar.read'))
        or (e.visibility = 'personal' and e.created_by = (select auth.uid()))
        or (e.visibility = 'assigned' and (
          e.created_by = (select auth.uid())
          or e.assigned_user_id = (select auth.uid())
          or private.has_permission(e.organization_id, 'calendar.manage')
        ))
      )
  )
);

drop policy if exists calendar_notifications_recipient_mark_read on public.calendar_notifications;
create policy calendar_notifications_recipient_mark_read
on public.calendar_notifications for update to authenticated
using (
  recipient_id = (select auth.uid())
  and exists (
    select 1
    from public.calendar_events e
    where e.id = calendar_notifications.event_id
      and e.organization_id = calendar_notifications.organization_id
      and (
        (e.visibility = 'company' and private.has_permission(e.organization_id, 'calendar.read'))
        or (e.visibility = 'personal' and e.created_by = (select auth.uid()))
        or (e.visibility = 'assigned' and (
          e.created_by = (select auth.uid())
          or e.assigned_user_id = (select auth.uid())
          or private.has_permission(e.organization_id, 'calendar.manage')
        ))
      )
  )
)
with check (recipient_id = (select auth.uid()));

create or replace function public.process_calendar_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_inserted integer := 0;
begin
  with due_recipients as (
    select e.id as event_id, e.organization_id, e.title, e.starts_at, e.assigned_user_id as recipient_id
    from public.calendar_events e
    where e.status = 'scheduled'
      and e.visibility = 'assigned'
      and e.assigned_user_id is not null
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
    union
    select e.id, e.organization_id, e.title, e.starts_at, e.created_by
    from public.calendar_events e
    where e.status = 'scheduled'
      and e.visibility = 'personal'
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
    union
    select e.id, e.organization_id, e.title, e.starts_at, m.user_id
    from public.calendar_events e
    join public.organization_members m
      on m.organization_id = e.organization_id and m.status = 'active'
    where e.status = 'scheduled'
      and e.visibility = 'company'
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
      and private.user_has_permission(e.organization_id, m.user_id, 'calendar.read')
    union
    select e.id, e.organization_id, e.title, e.starts_at, o.owner_user_id
    from public.calendar_events e
    join public.organizations o on o.id = e.organization_id
    where e.status = 'scheduled'
      and e.visibility = 'company'
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
  )
  insert into public.calendar_notifications(
    organization_id, event_id, recipient_id, title, starts_at
  )
  select d.organization_id, d.event_id, d.recipient_id, d.title, d.starts_at
  from due_recipients d
  where not exists (
    select 1 from public.calendar_notifications n
    where n.event_id = d.event_id and n.recipient_id = d.recipient_id
  )
  on conflict (event_id, recipient_id) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$function$;

revoke all on function public.process_calendar_reminders() from public, anon, authenticated;
grant execute on function public.process_calendar_reminders() to service_role;

commit;
