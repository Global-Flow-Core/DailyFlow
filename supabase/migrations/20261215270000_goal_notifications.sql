-- Goal assignment notifications, integrated into the existing notification centre.
begin;

create table public.goal_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  notification_type text not null check(notification_type in ('goal_assigned','goal_due_soon','goal_overdue','goal_completed')),
  title text not null check(length(trim(title)) between 1 and 160),
  message text not null check(length(trim(message)) between 1 and 500),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint goal_notifications_location_fk foreign key(organization_id,location_id)
    references public.locations(organization_id,id) on delete cascade
);

create index goal_notifications_recipient_idx
  on public.goal_notifications(organization_id,recipient_id,created_at desc);

alter table public.goal_notifications enable row level security;
create policy goal_notifications_read_recipient on public.goal_notifications
  for select to authenticated
  using (
    recipient_id=(select auth.uid())
    and private.has_permission(organization_id,'goals.read')
    and private.can_access_location(location_id)
  );
revoke all on public.goal_notifications from public,anon,authenticated;
grant select on public.goal_notifications to authenticated;

create or replace function public.assign_goal_to_member(
  p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_user_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare
  v_assignment_id uuid;
  v_goal_title text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'goals.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id=p_organization_id
      and m.user_id=p_user_id and m.status='active'
  ) then
    raise exception 'member_not_active' using errcode='22023';
  end if;
  select g.title into v_goal_title from public.goals g
    where g.id=p_goal_id and g.organization_id=p_organization_id
      and g.location_id=p_location_id and g.status='active'
    for update;
  if not found then
    raise exception 'goal_not_assignable' using errcode='22023';
  end if;

  insert into public.goal_assignments(
    organization_id,location_id,goal_id,user_id,assigned_by
  ) values (
    p_organization_id,p_location_id,p_goal_id,p_user_id,(select auth.uid())
  )
  on conflict(goal_id,user_id) do update
    set assigned_by=excluded.assigned_by,created_at=now()
  returning id into v_assignment_id;

  insert into public.goal_notifications(
    organization_id,location_id,recipient_id,goal_id,notification_type,title,message
  ) values (
    p_organization_id,p_location_id,p_user_id,p_goal_id,'goal_assigned',
    'Nouvel objectif attribué',
    'Vous avez été désigné responsable de l’objectif : ' || v_goal_title
  );

  return v_assignment_id;
end;
$function$;

create or replace function public.mark_goal_notification_read(p_notification_id uuid)
returns void language plpgsql security definer set search_path=''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  update public.goal_notifications n
    set read_at=now()
    where n.id=p_notification_id
      and n.recipient_id=(select auth.uid())
      and private.has_permission(n.organization_id,'goals.read')
      and private.can_access_location(n.location_id);
end;
$function$;

revoke all on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) from public,anon;
revoke all on function public.mark_goal_notification_read(uuid) from public,anon;
grant execute on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) to authenticated,service_role;
grant execute on function public.mark_goal_notification_read(uuid) to authenticated,service_role;

commit;
