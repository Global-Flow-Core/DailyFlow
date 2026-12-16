-- Daily goal reminders and automatic completion notifications.
begin;

create unique index goal_notifications_once_per_type
  on public.goal_notifications(goal_id,recipient_id,notification_type);

create or replace function public.update_manual_goal_progress(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_current_value numeric
)
returns void language plpgsql security definer set search_path=''
as $function$
declare
 v_goal public.goals%rowtype;
 v_completed boolean;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if p_current_value is null or p_current_value<0 or p_current_value>99999999999999 then
  raise exception 'invalid_goal_progress' using errcode='22023';
 end if;
 select * into v_goal from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id
 for update;
 if not found or v_goal.status not in ('active','completed') or v_goal.goal_type<>'manual' then
  raise exception 'goal_not_updatable' using errcode='22023';
 end if;
 v_completed := p_current_value>=v_goal.target_value;
 update public.goals set current_value=p_current_value,
  status=case when v_completed then 'completed' else 'active' end,
  updated_at=now()
 where id=p_goal_id and organization_id=p_organization_id and location_id=p_location_id;

 if v_completed and v_goal.status<>'completed' then
  insert into public.goal_notifications(
   organization_id,location_id,recipient_id,goal_id,notification_type,title,message
  )
  select v_goal.organization_id,v_goal.location_id,recipients.user_id,v_goal.id,
   'goal_completed','Objectif atteint','L’objectif « ' || v_goal.title || ' » a été atteint.'
  from (
   select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
   union select v_goal.created_by
  ) recipients
  on conflict(goal_id,recipient_id,notification_type) do nothing;
 end if;
end;
$function$;

create or replace function public.process_goal_automated_notifications()
returns integer language plpgsql security definer set search_path=''
as $function$
declare
 v_goal record;
 v_today date;
 v_progress numeric;
 v_inserted integer := 0;
 v_count integer;
begin
 for v_goal in
  select g.*,o.timezone
  from public.goals g
  join public.organizations o on o.id=g.organization_id
  where g.status='active'
 loop
  begin
   v_today := (now() at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan'))::date;
  exception when others then
   v_today := (now() at time zone 'Africa/Abidjan')::date;
  end;

  if v_goal.goal_type='sales_count' then
   select count(*)::numeric into v_progress
   from public.sales s
   where s.organization_id=v_goal.organization_id
    and s.location_id=v_goal.location_id
    and s.status='completed'
    and s.sold_at >= (v_goal.starts_on::timestamp at time zone 'UTC')
    and s.sold_at < ((v_goal.due_on + 1)::timestamp at time zone 'UTC');

   update public.goals set current_value=v_progress,updated_at=now()
    where id=v_goal.id and status='active';
   if v_progress>=v_goal.target_value then
    update public.goals set status='completed',updated_at=now()
     where id=v_goal.id and status='active';
    if found then
     with recipients as (
      select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
      union select v_goal.created_by
     )
     insert into public.goal_notifications(
      organization_id,location_id,recipient_id,goal_id,notification_type,title,message
     )
     select v_goal.organization_id,v_goal.location_id,r.user_id,v_goal.id,
      'goal_completed','Objectif atteint','L’objectif « ' || v_goal.title || ' » a été atteint.'
     from recipients r
     on conflict(goal_id,recipient_id,notification_type) do nothing;
     get diagnostics v_count = row_count;
     v_inserted := v_inserted + v_count;
    end if;
   end if;
  end if;

  if v_goal.due_on = v_today + 3 then
   with recipients as (
    select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
    union select v_goal.created_by
   )
   insert into public.goal_notifications(
    organization_id,location_id,recipient_id,goal_id,notification_type,title,message
   )
   select v_goal.organization_id,v_goal.location_id,r.user_id,v_goal.id,
    'goal_due_soon','Échéance proche','L’objectif « ' || v_goal.title || ' » arrive à échéance dans trois jours.'
   from recipients r
   on conflict(goal_id,recipient_id,notification_type) do nothing;
   get diagnostics v_count = row_count;
   v_inserted := v_inserted + v_count;
  end if;

  if v_goal.due_on < v_today then
   with recipients as (
    select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
    union select v_goal.created_by
   )
   insert into public.goal_notifications(
    organization_id,location_id,recipient_id,goal_id,notification_type,title,message
   )
   select v_goal.organization_id,v_goal.location_id,r.user_id,v_goal.id,
    'goal_overdue','Objectif en retard','L’objectif « ' || v_goal.title || ' » a dépassé son échéance.'
   from recipients r
   on conflict(goal_id,recipient_id,notification_type) do nothing;
   get diagnostics v_count = row_count;
   v_inserted := v_inserted + v_count;
  end if;
 end loop;
 return v_inserted;
end;
$function$;

revoke all on function public.process_goal_automated_notifications() from public,anon,authenticated;
grant execute on function public.process_goal_automated_notifications() to service_role;

select cron.schedule(
 'dailyflow-goal-automated-notifications',
 '0 * * * *',
 $job$select public.process_goal_automated_notifications();$job$
);

commit;
