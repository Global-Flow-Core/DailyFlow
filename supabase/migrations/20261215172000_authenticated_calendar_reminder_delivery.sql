-- Allow an authenticated calendar participant to materialize their own due reminder.
begin;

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
    set title = excluded.title
  returning id into v_notification_id;

  return v_notification_id;
end;
$function$;

revoke all on function public.deliver_calendar_reminder(uuid) from public, anon;
grant execute on function public.deliver_calendar_reminder(uuid) to authenticated;

commit;
