-- Award non-monetary recognition points when an assigned goal is completed.
begin;

alter table public.goal_notifications
  drop constraint if exists goal_notifications_notification_type_check;
alter table public.goal_notifications
  add constraint goal_notifications_notification_type_check
  check (notification_type in (
    'goal_assigned','goal_due_soon','goal_overdue','goal_completed',
    'goal_limit_exceeded','goal_team_risk','goal_reward'
  ));

create table public.goal_reward_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  goal_id uuid not null,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  goal_title text not null,
  points integer not null default 10 check(points between 1 and 1000),
  badge_code text not null default 'goal_completed',
  awarded_at timestamptz not null default now(),
  constraint goal_reward_events_location_fk foreign key(organization_id,location_id)
    references public.locations(organization_id,id) on delete cascade,
  constraint goal_reward_events_once unique(organization_id,goal_id,recipient_id)
);

create index goal_reward_events_recipient_idx
  on public.goal_reward_events(organization_id,recipient_id,awarded_at desc);

alter table public.goal_reward_events enable row level security;
create policy goal_reward_events_read_recipient on public.goal_reward_events
  for select to authenticated
  using (
    recipient_id=(select auth.uid())
    and private.has_permission(organization_id,'goals.read')
    and private.can_access_location(location_id)
  );
revoke all on public.goal_reward_events from public,anon,authenticated;
grant select on public.goal_reward_events to authenticated;

create or replace function private.award_goal_completion_rewards()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_award record;
begin
  if new.status <> 'completed' or old.status = 'completed' then
    return new;
  end if;

  for v_award in
    select distinct recipients.user_id
    from (
      select ga.user_id
      from public.goal_assignments ga
      where ga.organization_id=new.organization_id
        and ga.location_id=new.location_id
        and ga.goal_id=new.id
      union
      select tam.user_id
      from public.goal_team_assignments ta
      join public.goal_team_assignment_members tam on tam.team_assignment_id=ta.id
      where ta.organization_id=new.organization_id
        and ta.location_id=new.location_id
        and ta.goal_id=new.id
    ) recipients
    join public.organization_members om
      on om.organization_id=new.organization_id
      and om.user_id=recipients.user_id
      and om.status='active'
    where private.member_can_access_location(new.organization_id,recipients.user_id,new.location_id)
      and private.member_has_permission(new.organization_id,recipients.user_id,'goals.read')
      and (
        new.goal_type not in ('sales_count','sales_revenue')
        or private.member_has_permission(new.organization_id,recipients.user_id,'sales.read')
      )
      and (
        new.goal_type not in ('sales_revenue','expense_limit')
        or private.member_has_permission(new.organization_id,recipients.user_id,'finance.read')
      )
      and (
        new.goal_type <> 'stock_quantity'
        or private.member_has_permission(new.organization_id,recipients.user_id,'stock.read')
      )
  loop
    insert into public.goal_reward_events(
      organization_id,location_id,goal_id,recipient_id,goal_title,points,badge_code
    ) values (
      new.organization_id,new.location_id,new.id,v_award.user_id,new.title,10,'goal_completed'
    )
    on conflict(organization_id,goal_id,recipient_id) do nothing;

    if found then
      insert into public.goal_notifications(
        organization_id,location_id,recipient_id,goal_id,notification_type,title,message
      ) values (
        new.organization_id,new.location_id,v_award.user_id,new.id,'goal_reward',
        'Bravo ! Vous avez gagné 10 points',
        'Votre contribution à l’objectif « ' || new.title || ' » vous rapporte 10 points de reconnaissance.'
      );
    end if;
  end loop;

  return new;
end;
$function$;

revoke all on function private.award_goal_completion_rewards() from public,anon,authenticated;
drop trigger if exists goal_completion_rewards on public.goals;
create trigger goal_completion_rewards
  after update of status on public.goals
  for each row
  when (new.status='completed' and old.status is distinct from new.status)
  execute function private.award_goal_completion_rewards();

commit;
