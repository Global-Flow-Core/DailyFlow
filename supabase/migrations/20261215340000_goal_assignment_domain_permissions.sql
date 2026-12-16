-- Prevent assignment notifications and team membership from exposing restricted goal types.
begin;

create or replace function private.member_has_permission(
 p_organization_id uuid,p_user_id uuid,p_permission_code text
)
returns boolean language sql stable security definer set search_path=''
as $function$
 select exists(
  select 1
  from public.organization_members m
  join public.permissions p on p.code=p_permission_code
  where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active'
   and (
    (
     exists(select 1 from public.organization_role_permission_configs c
      where c.organization_id=p_organization_id and c.role_id=m.role_id)
     and exists(select 1 from public.organization_role_permissions rp
      where rp.organization_id=p_organization_id and rp.role_id=m.role_id and rp.permission_id=p.id)
    )
    or
    (
     not exists(select 1 from public.organization_role_permission_configs c
      where c.organization_id=p_organization_id and c.role_id=m.role_id)
     and exists(select 1 from public.role_permissions rp
      where rp.role_id=m.role_id and rp.permission_id=p.id)
    )
   )
 );
$function$;
revoke all on function private.member_has_permission(uuid,uuid,text) from public,anon,authenticated;

create or replace function public.assign_goal_to_member(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_user_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_assignment_id uuid; v_title text; v_type text;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if not exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active') then
  raise exception 'member_not_active' using errcode='22023';
 end if;
 select g.title,g.goal_type into v_title,v_type from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id and g.status='active'
 for update;
 if not found then raise exception 'goal_not_assignable' using errcode='22023'; end if;
 if not private.member_has_permission(p_organization_id,p_user_id,'goals.read')
  or (v_type='sales_count' and not private.member_has_permission(p_organization_id,p_user_id,'sales.read'))
  or (v_type='sales_revenue' and (not private.member_has_permission(p_organization_id,p_user_id,'finance.read') or not private.member_has_permission(p_organization_id,p_user_id,'sales.read')))
  or (v_type='expense_limit' and not private.member_has_permission(p_organization_id,p_user_id,'finance.read'))
  or (v_type='stock_quantity' and not private.member_has_permission(p_organization_id,p_user_id,'stock.read')) then
  raise exception 'member_missing_goal_permissions' using errcode='42501';
 end if;
 insert into public.goal_assignments(organization_id,location_id,goal_id,user_id,assigned_by)
 values(p_organization_id,p_location_id,p_goal_id,p_user_id,(select auth.uid()))
 on conflict(goal_id,user_id) do update set assigned_by=excluded.assigned_by,created_at=now()
 returning id into v_assignment_id;
 insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
 values(p_organization_id,p_location_id,p_user_id,p_goal_id,'goal_assigned','Nouvel objectif attribué',
  'Vous avez été désigné responsable de l’objectif : ' || v_title)
 on conflict(goal_id,recipient_id,notification_type) do nothing;
 return v_assignment_id;
end;
$function$;

create or replace function public.add_goal_team_member(p_organization_id uuid,p_team_id uuid,p_user_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid; v_goal record;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if not exists(select 1 from public.goal_teams t where t.id=p_team_id and t.organization_id=p_organization_id and t.is_active) then
  raise exception 'team_not_active' using errcode='22023';
 end if;
 if not exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active') then
  raise exception 'member_not_active' using errcode='22023';
 end if;
 for v_goal in
  select g.goal_type from public.goal_team_assignments a join public.goals g on g.id=a.goal_id
  where a.team_id=p_team_id and a.organization_id=p_organization_id and g.status='active'
 loop
  if not private.member_has_permission(p_organization_id,p_user_id,'goals.read')
   or (v_goal.goal_type='sales_count' and not private.member_has_permission(p_organization_id,p_user_id,'sales.read'))
   or (v_goal.goal_type='sales_revenue' and (not private.member_has_permission(p_organization_id,p_user_id,'finance.read') or not private.member_has_permission(p_organization_id,p_user_id,'sales.read')))
   or (v_goal.goal_type='expense_limit' and not private.member_has_permission(p_organization_id,p_user_id,'finance.read'))
   or (v_goal.goal_type='stock_quantity' and not private.member_has_permission(p_organization_id,p_user_id,'stock.read')) then
   raise exception 'member_missing_goal_permissions' using errcode='42501';
  end if;
 end loop;
 insert into public.goal_team_members(organization_id,team_id,user_id,added_by)
 values(p_organization_id,p_team_id,p_user_id,(select auth.uid()))
 on conflict(team_id,user_id) do update set added_by=excluded.added_by,created_at=now()
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function public.assign_goal_to_team(p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_team_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid; v_title text; v_type text; v_user uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if not exists(select 1 from public.goal_teams t where t.id=p_team_id and t.organization_id=p_organization_id and t.is_active) then
  raise exception 'team_not_active' using errcode='22023';
 end if;
 select g.title,g.goal_type into v_title,v_type from public.goals g
 where g.id=p_goal_id and g.organization_id=p_organization_id and g.location_id=p_location_id and g.status='active'
 for update;
 if not found then raise exception 'goal_not_assignable' using errcode='22023'; end if;
 if not exists(select 1 from public.goal_team_members tm where tm.team_id=p_team_id and tm.organization_id=p_organization_id) then
  raise exception 'team_has_no_members' using errcode='22023';
 end if;
 for v_user in select tm.user_id from public.goal_team_members tm where tm.team_id=p_team_id and tm.organization_id=p_organization_id
 loop
  if not private.member_has_permission(p_organization_id,v_user,'goals.read')
   or (v_type='sales_count' and not private.member_has_permission(p_organization_id,v_user,'sales.read'))
   or (v_type='sales_revenue' and (not private.member_has_permission(p_organization_id,v_user,'finance.read') or not private.member_has_permission(p_organization_id,v_user,'sales.read')))
   or (v_type='expense_limit' and not private.member_has_permission(p_organization_id,v_user,'finance.read'))
   or (v_type='stock_quantity' and not private.member_has_permission(p_organization_id,v_user,'stock.read')) then
   raise exception 'team_member_missing_goal_permissions' using errcode='42501';
  end if;
 end loop;
 insert into public.goal_team_assignments(organization_id,location_id,goal_id,team_id,assigned_by)
 values(p_organization_id,p_location_id,p_goal_id,p_team_id,(select auth.uid()))
 on conflict(goal_id,team_id) do update set assigned_by=excluded.assigned_by,created_at=now()
 returning id into v_id;
 insert into public.goal_notifications(organization_id,location_id,recipient_id,goal_id,notification_type,title,message)
 select p_organization_id,p_location_id,tm.user_id,p_goal_id,'goal_assigned','Objectif attribué à votre équipe',
  'Votre équipe a reçu l’objectif : ' || v_title
 from public.goal_team_members tm where tm.team_id=p_team_id and tm.organization_id=p_organization_id
 on conflict(goal_id,recipient_id,notification_type) do nothing;
 return v_id;
end;
$function$;

drop policy if exists goal_notifications_read_recipient on public.goal_notifications;
create policy goal_notifications_read_recipient on public.goal_notifications
 for select to authenticated
 using(
  recipient_id=(select auth.uid())
  and private.has_permission(organization_id,'goals.read')
  and private.can_access_location(location_id)
  and exists(
   select 1 from public.goals g where g.id=goal_notifications.goal_id and g.organization_id=goal_notifications.organization_id
    and (
     g.goal_type='manual'
     or (g.goal_type='sales_count' and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='sales_revenue' and private.has_permission(g.organization_id,'finance.read') and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='expense_limit' and private.has_permission(g.organization_id,'finance.read'))
     or (g.goal_type='stock_quantity' and private.has_permission(g.organization_id,'stock.read'))
    )
  )
 );

commit;
