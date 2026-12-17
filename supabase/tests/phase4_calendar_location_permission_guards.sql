-- Calendar reminders and notification reads/updates must honor location scope.
do $$
declare v_delivery text; v_read text; v_update text; v_check text;
begin
 select pg_get_functiondef('public.deliver_calendar_reminder(uuid)'::regprocedure) into v_delivery;
 select qual into v_read from pg_policies where schemaname='public' and tablename='calendar_notifications' and policyname='calendar_notifications_recipient_read';
 select qual,with_check into v_update,v_check from pg_policies where schemaname='public' and tablename='calendar_notifications' and policyname='calendar_notifications_recipient_mark_read';
 if position('private.can_access_location' in v_delivery)=0 then raise exception 'calendar_reminder_delivery_missing_location_guard'; end if;
 if v_read is null or position('private.can_access_location' in v_read)=0 then raise exception 'calendar_notification_read_missing_location_guard'; end if;
 if v_update is null or position('private.can_access_location' in v_update)=0 then raise exception 'calendar_notification_update_missing_location_guard'; end if;
 if v_check is null or position('private.can_access_location' in v_check)=0 then raise exception 'calendar_notification_check_missing_location_guard'; end if;
 if not (select prosecdef from pg_proc where oid='public.deliver_calendar_reminder(uuid)'::regprocedure)
    or has_function_privilege('anon','public.deliver_calendar_reminder(uuid)'::regprocedure,'EXECUTE') then
  raise exception 'calendar_reminder_rpc_security_invalid';
 end if;
end $$;
select 'Phase 4 calendar location permission boundaries verified' as result;
