-- Calendar reminder delivery and notification access must respect assigned location scope.
create or replace function public.deliver_calendar_reminder(p_event_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_user_id uuid := (select auth.uid()); v_event public.calendar_events%rowtype; v_notification_id uuid;
begin
 if v_user_id is null then raise exception 'authentication_required' using errcode='42501'; end if;
 select * into v_event from public.calendar_events e
 where e.id=p_event_id and e.status='scheduled' and e.reminder_minutes>0
   and e.starts_at>now() and e.starts_at-make_interval(mins=>e.reminder_minutes)<=now();
 if not found then raise exception 'reminder_not_due' using errcode='22023'; end if;
 if not private.is_active_org_member(v_event.organization_id,v_user_id) then raise exception 'forbidden' using errcode='42501'; end if;
 if v_event.location_id is not null and not private.can_access_location(v_event.location_id) then
   raise exception 'forbidden' using errcode='42501';
 end if;
 if not (
   (v_event.visibility='company' and private.has_permission(v_event.organization_id,'calendar.read'))
   or (v_event.visibility='assigned' and v_event.assigned_user_id=v_user_id)
   or (v_event.visibility='personal' and v_event.created_by=v_user_id)
 ) then raise exception 'forbidden' using errcode='42501'; end if;
 insert into public.calendar_notifications(organization_id,event_id,recipient_id,title,starts_at)
 values(v_event.organization_id,v_event.id,v_user_id,v_event.title,v_event.starts_at)
 on conflict(event_id,recipient_id) do update set title=excluded.title,starts_at=excluded.starts_at
 returning id into v_notification_id;
 return v_notification_id;
end;
$function$;

drop policy if exists calendar_notifications_recipient_read on public.calendar_notifications;
create policy calendar_notifications_recipient_read on public.calendar_notifications
for select to authenticated using (
 recipient_id=(select auth.uid()) and private.is_active_org_member(organization_id,(select auth.uid()))
 and exists(select 1 from public.calendar_events e
  where e.id=calendar_notifications.event_id and e.organization_id=calendar_notifications.organization_id
   and (e.location_id is null or private.can_access_location(e.location_id))
   and ((e.visibility='company' and private.has_permission(e.organization_id,'calendar.read'))
    or (e.visibility='personal' and e.created_by=(select auth.uid()))
    or (e.visibility='assigned' and (e.created_by=(select auth.uid()) or e.assigned_user_id=(select auth.uid())
      or private.has_permission(e.organization_id,'calendar.manage'))))
 )
);

drop policy if exists calendar_notifications_recipient_mark_read on public.calendar_notifications;
create policy calendar_notifications_recipient_mark_read on public.calendar_notifications
for update to authenticated using (
 recipient_id=(select auth.uid()) and private.is_active_org_member(organization_id,(select auth.uid()))
 and exists(select 1 from public.calendar_events e
  where e.id=calendar_notifications.event_id and e.organization_id=calendar_notifications.organization_id
   and (e.location_id is null or private.can_access_location(e.location_id))
   and ((e.visibility='company' and private.has_permission(e.organization_id,'calendar.read'))
    or (e.visibility='personal' and e.created_by=(select auth.uid()))
    or (e.visibility='assigned' and (e.created_by=(select auth.uid()) or e.assigned_user_id=(select auth.uid())
      or private.has_permission(e.organization_id,'calendar.manage'))))
 )
) with check (
 recipient_id=(select auth.uid()) and private.is_active_org_member(organization_id,(select auth.uid()))
 and exists(select 1 from public.calendar_events e
  where e.id=calendar_notifications.event_id and e.organization_id=calendar_notifications.organization_id
   and (e.location_id is null or private.can_access_location(e.location_id))
   and ((e.visibility='company' and private.has_permission(e.organization_id,'calendar.read'))
    or (e.visibility='personal' and e.created_by=(select auth.uid()))
    or (e.visibility='assigned' and (e.created_by=(select auth.uid()) or e.assigned_user_id=(select auth.uid())
      or private.has_permission(e.organization_id,'calendar.manage'))))
 )
);
