-- The scheduled reminder worker must apply the same per-establishment
-- scope as calendar reads, including assigned and company-wide events.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef('public.process_calendar_reminders()'::regprocedure)
    into v_definition;

  if v_definition is null then
    raise exception 'calendar_reminder_worker_missing';
  end if;

  if position('member_locations' in v_definition) = 0 then
    raise exception 'calendar_reminder_worker_missing_location_membership_guard';
  end if;

  if position('private.user_has_permission' in v_definition) = 0 then
    raise exception 'calendar_reminder_worker_missing_calendar_read_permission_guard';
  end if;

  if position('e.visibility=''assigned''' in v_definition) = 0
     or position('e.visibility=''personal''' in v_definition) = 0
     or position('e.visibility=''company''' in v_definition) = 0 then
    raise exception 'calendar_reminder_worker_missing_visibility_scopes';
  end if;

  if not (select prosecdef
          from pg_proc
          where oid='public.process_calendar_reminders()'::regprocedure) then
    raise exception 'calendar_reminder_worker_security_definer_required';
  end if;

  if has_function_privilege('authenticated',
      'public.process_calendar_reminders()'::regprocedure,'EXECUTE') then
    raise exception 'calendar_reminder_worker_must_not_be_client_executable';
  end if;
end $$;

select 'Calendar scheduled reminder worker permission boundaries verified' as result;
