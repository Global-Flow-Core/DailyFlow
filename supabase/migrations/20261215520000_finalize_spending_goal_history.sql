-- Count a completed spending-cap objective as achieved once its deadline has passed without exceeding the cap.
begin;

create or replace function private.capture_goal_performance_snapshots()
returns integer
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_goal record;
  v_user record;
  v_progress numeric;
  v_snapshot_date date;
  v_status text;
  v_count integer:=0;
begin
  for v_goal in
    select g.*,o.timezone
    from public.goals g
    join public.organizations o on o.id=g.organization_id
    where g.status in ('active','completed')
  loop
    begin
      v_snapshot_date:=(now() at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan'))::date;
    exception when others then
      v_snapshot_date:=(now() at time zone 'Africa/Abidjan')::date;
    end;

    v_progress:=coalesce(v_goal.current_value,0);
    v_status:=case
      when v_goal.goal_type='expense_limit' and v_snapshot_date>v_goal.due_on and v_progress<=v_goal.target_value then 'completed'
      else v_goal.status
    end;

    for v_user in
      select distinct assigned.user_id
      from (
        select ga.user_id
        from public.goal_assignments ga
        where ga.organization_id=v_goal.organization_id and ga.location_id=v_goal.location_id
          and ga.goal_id=v_goal.id
        union
        select tam.user_id
        from public.goal_team_assignments ta
        join public.goal_team_assignment_members tam on tam.team_assignment_id=ta.id
        where ta.organization_id=v_goal.organization_id and ta.location_id=v_goal.location_id
          and ta.goal_id=v_goal.id
      ) assigned
      join public.organization_members om
        on om.organization_id=v_goal.organization_id and om.user_id=assigned.user_id and om.status='active'
      where private.member_can_access_location(v_goal.organization_id,assigned.user_id,v_goal.location_id)
        and private.member_has_permission(v_goal.organization_id,assigned.user_id,'goals.read')
        and (v_goal.goal_type not in ('sales_count','sales_revenue') or private.member_has_permission(v_goal.organization_id,assigned.user_id,'sales.read'))
        and (v_goal.goal_type not in ('sales_revenue','expense_limit') or private.member_has_permission(v_goal.organization_id,assigned.user_id,'finance.read'))
        and (v_goal.goal_type<>'stock_quantity' or private.member_has_permission(v_goal.organization_id,assigned.user_id,'stock.read'))
    loop
      insert into public.goal_performance_snapshots(
        organization_id,location_id,goal_id,user_id,snapshot_date,
        goal_title,goal_type,target_value,current_value,unit_label,status
      ) values (
        v_goal.organization_id,v_goal.location_id,v_goal.id,v_user.user_id,v_snapshot_date,
        v_goal.title,v_goal.goal_type,v_goal.target_value,v_progress,v_goal.unit_label,v_status
      )
      on conflict(organization_id,location_id,goal_id,user_id,snapshot_date)
      do update set goal_title=excluded.goal_title,goal_type=excluded.goal_type,
        target_value=excluded.target_value,current_value=excluded.current_value,
        unit_label=excluded.unit_label,status=excluded.status,created_at=now();
      v_count:=v_count+1;
    end loop;
  end loop;
  return v_count;
end;
$function$;

revoke all on function private.capture_goal_performance_snapshots() from public,anon,authenticated;
grant execute on function private.capture_goal_performance_snapshots() to service_role;

commit;
