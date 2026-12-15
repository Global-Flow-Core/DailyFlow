-- Revoke calendar events and reminders when a member is no longer active in the organization.
begin;

create or replace function private.is_active_org_member(
  p_organization_id uuid,
  p_user_id uuid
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
      where m.organization_id = p_organization_id
        and m.user_id = p_user_id
        and m.status = 'active'
    );
$function$;

revoke all on function private.is_active_org_member(uuid, uuid) from public, anon, authenticated;

drop policy if exists calendar_events_read on public.calendar_events;
create policy calendar_events_read
on public.calendar_events for select to authenticated
using (
  private.is_active_org_member(organization_id, (select auth.uid()))
  and (location_id is null or private.can_access_location(location_id))
  and (
    (visibility = 'company' and private.has_permission(organization_id,'calendar.read'))
    or (visibility = 'assigned' and (
      created_by = (select auth.uid())
      or assigned_user_id = (select auth.uid())
      or private.has_permission(organization_id,'calendar.manage')
    ))
    or (visibility = 'personal' and created_by = (select auth.uid()))
  )
);

drop policy if exists calendar_events_update on public.calendar_events;
create policy calendar_events_update
on public.calendar_events for update to authenticated
using (
  private.is_active_org_member(organization_id, (select auth.uid()))
  and (
    private.has_permission(organization_id,'calendar.manage')
    or (created_by = (select auth.uid()) and visibility = 'personal')
  )
)
with check (
  private.is_active_org_member(organization_id, (select auth.uid()))
  and (
    private.has_permission(organization_id,'calendar.manage')
    or (created_by = (select auth.uid()) and visibility = 'personal' and assigned_user_id is null)
  )
);

drop policy if exists calendar_events_delete on public.calendar_events;
create policy calendar_events_delete
on public.calendar_events for delete to authenticated
using (
  private.is_active_org_member(organization_id, (select auth.uid()))
  and (
    private.has_permission(organization_id,'calendar.manage')
    or (created_by = (select auth.uid()) and visibility = 'personal')
  )
);

drop policy if exists calendar_notifications_recipient_read on public.calendar_notifications;
create policy calendar_notifications_recipient_read
on public.calendar_notifications for select to authenticated
using (
  recipient_id = (select auth.uid())
  and private.is_active_org_member(organization_id, (select auth.uid()))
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
  and private.is_active_org_member(organization_id, (select auth.uid()))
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
with check (
  recipient_id = (select auth.uid())
  and private.is_active_org_member(organization_id, (select auth.uid()))
);

create or replace function public.deliver_calendar_reminder(p_event_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_event public.calendar_events%rowtype;
  v_notification_id uuid;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select * into v_event
  from public.calendar_events e
  where e.id = p_event_id
    and e.status = 'scheduled'
    and e.reminder_minutes > 0
    and e.starts_at > now()
    and e.starts_at - make_interval(mins => e.reminder_minutes) <= now();

  if not found then
    raise exception 'reminder_not_due' using errcode = '22023';
  end if;

  if not private.is_active_org_member(v_event.organization_id, v_user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not (
    (v_event.visibility = 'company' and private.has_permission(v_event.organization_id,'calendar.read'))
    or (v_event.visibility = 'assigned' and v_event.assigned_user_id = v_user_id)
    or (v_event.visibility = 'personal' and v_event.created_by = v_user_id)
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.calendar_notifications(
    organization_id,event_id,recipient_id,title,starts_at
  ) values (
    v_event.organization_id,v_event.id,v_user_id,v_event.title,v_event.starts_at
  )
  on conflict (event_id,recipient_id) do update
    set title = excluded.title, starts_at = excluded.starts_at
  returning id into v_notification_id;

  return v_notification_id;
end;
$function$;

revoke all on function public.deliver_calendar_reminder(uuid) from public, anon;
grant execute on function public.deliver_calendar_reminder(uuid) to authenticated;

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
    join public.organization_members m
      on m.organization_id = e.organization_id
      and m.user_id = e.assigned_user_id
      and m.status = 'active'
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
      and private.is_active_org_member(e.organization_id, e.created_by)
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
    organization_id,event_id,recipient_id,title,starts_at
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
