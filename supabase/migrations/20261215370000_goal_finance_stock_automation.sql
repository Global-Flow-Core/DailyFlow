-- Extend scheduled goal calculations and reminders to stock/finance targets and teams.
begin;

alter table public.goal_notifications drop constraint if exists goal_notifications_notification_type_check;
alter table public.goal_notifications add constraint goal_notifications_notification_type_check
 check(notification_type in ('goal_assigned','goal_due_soon','goal_overdue','goal_completed','goal_limit_exceeded'));

create or replace function public.process_goal_automated_notifications()
returns integer language plpgsql security definer set search_path=''
as $function$
declare
 v_goal record;
 v_today date;
 v_progress numeric;
 v_inserted integer:=0;
 v_count integer;
 v_currency text;
 v_exponent integer;
 v_start timestamptz;
 v_end timestamptz;
begin
 for v_goal in
  select g.*,o.timezone,o.base_currency
  from public.goals g join public.organizations o on o.id=g.organization_id
  where g.status='active'
 loop
  begin
   v_today:=(now() at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan'))::date;
  exception when others then
   v_today:=(now() at time zone 'Africa/Abidjan')::date;
  end;

  v_progress:=v_goal.current_value;
  if v_goal.goal_type<>'manual' then
   v_start:=v_goal.starts_on::timestamp at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan');
   v_end:=(v_goal.due_on+1)::timestamp at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan');
   if v_goal.goal_type='sales_count' then
    select count(*)::numeric into v_progress from public.sales s
     where s.organization_id=v_goal.organization_id and s.location_id=v_goal.location_id
      and s.status='completed' and s.sold_at>=v_start and s.sold_at<v_end;
   elsif v_goal.goal_type='sales_revenue' then
    v_currency:=v_goal.base_currency;
    v_exponent:=case when v_currency in ('XOF','XAF') then 0 else 2 end;
    select coalesce(sum(s.total_minor),0)::numeric/power(10::numeric,v_exponent) into v_progress
     from public.sales s where s.organization_id=v_goal.organization_id and s.location_id=v_goal.location_id
      and s.status='completed' and s.currency=v_currency and s.sold_at>=v_start and s.sold_at<v_end;
   elsif v_goal.goal_type='expense_limit' then
    v_currency:=v_goal.base_currency;
    v_exponent:=case when v_currency in ('XOF','XAF') then 0 else 2 end;
    select coalesce(sum(e.amount_minor),0)::numeric/power(10::numeric,v_exponent) into v_progress
     from public.expenses e where e.organization_id=v_goal.organization_id and e.location_id=v_goal.location_id
      and e.currency=v_currency and e.expense_date between v_goal.starts_on and v_goal.due_on;
   elsif v_goal.goal_type='stock_quantity' then
    select coalesce(sum(greatest(il.quantity_on_hand-il.quantity_reserved,0)),0)::numeric into v_progress
     from public.inventory_levels il where il.organization_id=v_goal.organization_id
      and il.location_id=v_goal.location_id and il.product_id=v_goal.product_id;
   end if;

   if v_progress is distinct from v_goal.current_value then
    update public.goals set current_value=v_progress,updated_at=now()
     where id=v_goal.id and status='active';
   end if;

   if v_goal.goal_type='expense_limit' and v_progress>v_goal.target_value then
    with recipients as (
     select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
     union select tm.user_id from public.goal_team_assignments ta
      join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
      where ta.goal_id=v_goal.id
     union select v_goal.created_by
    )
    insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
    select v_goal.organization_id,v_goal.location_id,r.user_id,v_goal.id,'goal_limit_exceeded',
     'Plafond de dépenses dépassé','Les dépenses de l’objectif « '||v_goal.title||' » dépassent le plafond défini.'
    from recipients r on conflict(goal_id,recipient_id,notification_type) do nothing;
    get diagnostics v_count=row_count;
    v_inserted:=v_inserted+v_count;
   elsif v_goal.goal_type<>'expense_limit' and v_progress>=v_goal.target_value then
    update public.goals set status='completed',updated_at=now()
     where id=v_goal.id and status='active';
    if found then
     with recipients as (
      select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
      union select tm.user_id from public.goal_team_assignments ta
       join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
       where ta.goal_id=v_goal.id
      union select v_goal.created_by
     )
     insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
     select v_goal.organization_id,v_goal.location_id,r.user_id,v_goal.id,'goal_completed',
      'Objectif atteint','L’objectif « '||v_goal.title||' » a été atteint.'
     from recipients r on conflict(goal_id,recipient_id,notification_type) do nothing;
     get diagnostics v_count=row_count;
     v_inserted:=v_inserted+v_count;
    end if;
   end if;
  end if;

  if v_goal.due_on=v_today+3 then
   with recipients as (
    select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
    union select tm.user_id from public.goal_team_assignments ta
     join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
     where ta.goal_id=v_goal.id
    union select v_goal.created_by
   )
   insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
   select v_goal.organization_id,v_goal.location_id,r.user_id,v_goal.id,'goal_due_soon',
    'Échéance proche','L’objectif « '||v_goal.title||' » arrive à échéance dans trois jours.'
   from recipients r on conflict(goal_id,recipient_id,notification_type) do nothing;
   get diagnostics v_count=row_count;
   v_inserted:=v_inserted+v_count;
  end if;

  if v_goal.due_on<v_today then
   with recipients as (
    select ga.user_id from public.goal_assignments ga where ga.goal_id=v_goal.id
    union select tm.user_id from public.goal_team_assignments ta
     join public.goal_team_members tm on tm.team_id=ta.team_id and tm.organization_id=ta.organization_id
     where ta.goal_id=v_goal.id
    union select v_goal.created_by
   )
   insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
   select v_goal.organization_id,v_goal.location_id,r.user_id,v_goal.id,'goal_overdue',
    'Objectif en retard','L’objectif « '||v_goal.title||' » a dépassé son échéance.'
   from recipients r on conflict(goal_id,recipient_id,notification_type) do nothing;
   get diagnostics v_count=row_count;
   v_inserted:=v_inserted+v_count;
  end if;
 end loop;
 return v_inserted;
end;
$function$;

revoke all on function public.process_goal_automated_notifications() from public,anon,authenticated;
grant execute on function public.process_goal_automated_notifications() to service_role;

commit;
