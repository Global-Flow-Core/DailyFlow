-- Track collective recognition separately and expose secure period leaderboards.
begin;

create table public.goal_team_reward_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  goal_id uuid not null,
  team_assignment_id uuid not null references public.goal_team_assignments(id) on delete cascade,
  team_id uuid not null references public.goal_teams(id) on delete cascade,
  team_name text not null,
  goal_title text not null,
  points integer not null default 10 check(points between 1 and 1000),
  awarded_at timestamptz not null default now(),
  constraint goal_team_reward_events_location_fk foreign key(organization_id,location_id)
    references public.locations(organization_id,id) on delete cascade,
  constraint goal_team_reward_events_once unique(team_assignment_id)
);
create index goal_team_reward_events_org_period_idx
  on public.goal_team_reward_events(organization_id,awarded_at desc);
alter table public.goal_team_reward_events enable row level security;
revoke all on public.goal_team_reward_events from public,anon,authenticated;

create or replace function private.award_goal_completion_rewards()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_award record;
begin
 if new.status <> 'completed' or old.status = 'completed' then return new; end if;

 for v_award in
  select distinct recipients.user_id
  from (
   select ga.user_id from public.goal_assignments ga
    where ga.organization_id=new.organization_id and ga.location_id=new.location_id and ga.goal_id=new.id
   union
   select tam.user_id from public.goal_team_assignments ta
    join public.goal_team_assignment_members tam on tam.team_assignment_id=ta.id
    where ta.organization_id=new.organization_id and ta.location_id=new.location_id and ta.goal_id=new.id
  ) recipients
  join public.organization_members om on om.organization_id=new.organization_id and om.user_id=recipients.user_id and om.status='active'
  where private.member_can_access_location(new.organization_id,recipients.user_id,new.location_id)
   and private.member_has_permission(new.organization_id,recipients.user_id,'goals.read')
   and (new.goal_type not in ('sales_count','sales_revenue') or private.member_has_permission(new.organization_id,recipients.user_id,'sales.read'))
   and (new.goal_type not in ('sales_revenue','expense_limit') or private.member_has_permission(new.organization_id,recipients.user_id,'finance.read'))
   and (new.goal_type <> 'stock_quantity' or private.member_has_permission(new.organization_id,recipients.user_id,'stock.read'))
 loop
  insert into public.goal_reward_events(organization_id,location_id,goal_id,recipient_id,goal_title,points,badge_code)
  values(new.organization_id,new.location_id,new.id,v_award.user_id,new.title,10,'goal_completed')
  on conflict(organization_id,goal_id,recipient_id) do nothing;
  if found then
   insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
   values(new.organization_id,new.location_id,v_award.user_id,new.id,'goal_reward',
    'Bravo ! Vous avez gagné 10 points',
    'Votre contribution à l’objectif « ' || new.title || ' » vous rapporte 10 points de reconnaissance.');
  end if;
 end loop;

 insert into public.goal_team_reward_events(
  organization_id,location_id,goal_id,team_assignment_id,team_id,team_name,goal_title,points
 )
 select ta.organization_id,ta.location_id,ta.goal_id,ta.id,ta.team_id,t.name,new.title,10
 from public.goal_team_assignments ta
 join public.goal_teams t on t.id=ta.team_id and t.organization_id=ta.organization_id
 where ta.organization_id=new.organization_id and ta.location_id=new.location_id and ta.goal_id=new.id
 on conflict(team_assignment_id) do nothing;

 return new;
end;
$function$;
revoke all on function private.award_goal_completion_rewards() from public,anon,authenticated;

create or replace function public.get_goal_reward_leaderboard(
 p_organization_id uuid,p_from_date date,p_to_date date,p_limit integer default 10
)
returns table(user_id uuid,email text,points bigint,rewards bigint,completed_goals bigint)
language plpgsql stable security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_from_date is null or p_to_date is null or p_from_date>p_to_date or p_to_date>current_date or p_limit is null or p_limit<1 or p_limit>50 then
  raise exception 'invalid_period_or_limit' using errcode='22023';
 end if;
 return query
 select r.recipient_id,u.email::text,sum(r.points)::bigint,count(*)::bigint,count(distinct r.goal_id)::bigint
 from public.goal_reward_events r
 join public.organization_members om on om.organization_id=r.organization_id and om.user_id=r.recipient_id and om.status='active'
 join auth.users u on u.id=r.recipient_id
 where r.organization_id=p_organization_id
  and (r.awarded_at at time zone 'UTC')::date between p_from_date and p_to_date
  and private.can_access_location(r.location_id)
 group by r.recipient_id,u.email
 order by sum(r.points) desc,count(*) desc,u.email asc
 limit p_limit;
end;
$function$;
revoke all on function public.get_goal_reward_leaderboard(uuid,date,date,integer) from public,anon;
grant execute on function public.get_goal_reward_leaderboard(uuid,date,date,integer) to authenticated,service_role;

create or replace function public.get_goal_team_reward_leaderboard(
 p_organization_id uuid,p_from_date date,p_to_date date,p_limit integer default 10
)
returns table(team_id uuid,team_name text,points bigint,rewards bigint,completed_goals bigint)
language plpgsql stable security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_from_date is null or p_to_date is null or p_from_date>p_to_date or p_to_date>current_date or p_limit is null or p_limit<1 or p_limit>50 then
  raise exception 'invalid_period_or_limit' using errcode='22023';
 end if;
 return query
 select r.team_id,r.team_name,sum(r.points)::bigint,count(*)::bigint,count(distinct r.goal_id)::bigint
 from public.goal_team_reward_events r
 where r.organization_id=p_organization_id
  and (r.awarded_at at time zone 'UTC')::date between p_from_date and p_to_date
  and private.can_access_location(r.location_id)
 group by r.team_id,r.team_name
 order by sum(r.points) desc,count(*) desc,r.team_name asc
 limit p_limit;
end;
$function$;
revoke all on function public.get_goal_team_reward_leaderboard(uuid,date,date,integer) from public,anon;
grant execute on function public.get_goal_team_reward_leaderboard(uuid,date,date,integer) to authenticated,service_role;

commit;
