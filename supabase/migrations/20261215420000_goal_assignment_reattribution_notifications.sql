-- Re-open the personal assignment notification when an assignment is made again.
begin;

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
 on conflict(goal_id,recipient_id,notification_type) do update
 set title=excluded.title,message=excluded.message,created_at=now(),read_at=null;
 return v_assignment_id;
end;
$function$;

create or replace function public.assign_goal_to_team(
 p_organization_id uuid,p_location_id uuid,p_goal_id uuid,p_team_id uuid
)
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
 on conflict(goal_id,recipient_id,notification_type) do update
 set title=excluded.title,message=excluded.message,created_at=now(),read_at=null;
 return v_id;
end;
$function$;

revoke all on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.assign_goal_to_member(uuid,uuid,uuid,uuid) to authenticated,service_role;
revoke all on function public.assign_goal_to_team(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.assign_goal_to_team(uuid,uuid,uuid,uuid) to authenticated,service_role;

commit;
