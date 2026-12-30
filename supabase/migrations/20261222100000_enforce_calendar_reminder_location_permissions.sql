-- Keep scheduled calendar reminders aligned with the same establishment
-- and permission boundaries enforced by calendar RLS.
create or replace function public.process_calendar_reminders()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_inserted integer := 0;
begin
  with due_recipients as (
    select e.id as event_id, e.organization_id, e.title, e.starts_at,
           e.assigned_user_id as recipient_id
    from public.calendar_events e
    join public.organization_members m
      on m.organization_id=e.organization_id
     and m.user_id=e.assigned_user_id
     and m.status='active'
    where e.status='scheduled'
      and e.visibility='assigned'
      and e.assigned_user_id is not null
      and e.reminder_minutes>0
      and e.starts_at>now()
      and e.starts_at<=now()+make_interval(mins=>e.reminder_minutes)
      and (
        e.location_id is null
        or exists (
          select 1 from public.organizations o
          where o.id=e.organization_id and o.owner_user_id=m.user_id
        )
        or exists (
          select 1 from public.member_locations ml
          where ml.organization_id=e.organization_id
            and ml.location_id=e.location_id
            and ml.member_id=m.id
        )
      )

    union

    select e.id, e.organization_id, e.title, e.starts_at, e.created_by
    from public.calendar_events e
    where e.status='scheduled'
      and e.visibility='personal'
      and e.reminder_minutes>0
      and e.starts_at>now()
      and e.starts_at<=now()+make_interval(mins=>e.reminder_minutes)
      and private.is_active_org_member(e.organization_id,e.created_by)
      and (
        e.location_id is null
        or exists (
          select 1 from public.organizations o
          where o.id=e.organization_id and o.owner_user_id=e.created_by
        )
        or exists (
          select 1 from public.organization_members m
          join public.member_locations ml
            on ml.organization_id=m.organization_id and ml.member_id=m.id
          where m.organization_id=e.organization_id
            and m.user_id=e.created_by and m.status='active'
            and ml.location_id=e.location_id
        )
      )

    union

    select e.id, e.organization_id, e.title, e.starts_at, m.user_id
    from public.calendar_events e
    join public.organization_members m
      on m.organization_id=e.organization_id and m.status='active'
    where e.status='scheduled'
      and e.visibility='company'
      and e.reminder_minutes>0
      and e.starts_at>now()
      and e.starts_at<=now()+make_interval(mins=>e.reminder_minutes)
      and private.user_has_permission(e.organization_id,m.user_id,'calendar.read')
      and (
        e.location_id is null
        or exists (
          select 1 from public.organizations o
          where o.id=e.organization_id and o.owner_user_id=m.user_id
        )
        or exists (
          select 1 from public.member_locations ml
          where ml.organization_id=e.organization_id
            and ml.member_id=m.id
            and ml.location_id=e.location_id
        )
      )

    union

    select e.id, e.organization_id, e.title, e.starts_at, o.owner_user_id
    from public.calendar_events e
    join public.organizations o on o.id=e.organization_id
    where e.status='scheduled'
      and e.visibility='company'
      and e.reminder_minutes>0
      and e.starts_at>now()
      and e.starts_at<=now()+make_interval(mins=>e.reminder_minutes)
      and o.owner_user_id is not null
  )
  insert into public.calendar_notifications(
    organization_id,event_id,recipient_id,title,starts_at
  )
  select d.organization_id,d.event_id,d.recipient_id,d.title,d.starts_at
  from due_recipients d
  where not exists (
    select 1 from public.calendar_notifications n
    where n.event_id=d.event_id and n.recipient_id=d.recipient_id
  )
  on conflict (event_id,recipient_id) do nothing;

  get diagnostics v_inserted=row_count;
  return v_inserted;
end;
$function$;
