-- Daily, permission-aware snapshots of each member's assigned goal performance.
begin;

create table public.goal_performance_snapshots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  goal_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null,
  goal_title text not null,
  goal_type text not null,
  target_value numeric not null,
  current_value numeric not null,
  unit_label text not null,
  status text not null,
  created_at timestamptz not null default now(),
  constraint goal_performance_snapshots_location_fk
    foreign key(organization_id,location_id)
    references public.locations(organization_id,id) on delete cascade,
  constraint goal_performance_snapshots_goal_fk
    foreign key(goal_id) references public.goals(id) on delete cascade,
  constraint goal_performance_snapshots_unique
    unique(organization_id,location_id,goal_id,user_id,snapshot_date)
);

create index goal_performance_snapshots_history_idx
  on public.goal_performance_snapshots(organization_id,location_id,user_id,snapshot_date desc);

alter table public.goal_performance_snapshots enable row level security;
create policy goal_performance_snapshots_deny_client_read
  on public.goal_performance_snapshots for select to authenticated using(false);
revoke all on public.goal_performance_snapshots from public,anon,authenticated;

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
  v_currency text;
  v_exponent integer;
  v_start timestamptz;
  v_end timestamptz;
  v_count integer:=0;
  v_status text;
begin
  for v_goal in
    select g.*,o.timezone,o.base_currency
    from public.goals g
    join public.organizations o on o.id=g.organization_id
    where g.status in ('active','completed')
  loop
    begin
      v_snapshot_date:=(now() at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan'))::date;
    exception when others then
      v_snapshot_date:=(now() at time zone 'Africa/Abidjan')::date;
    end;

    v_progress:=v_goal.current_value;
    v_start:=v_goal.starts_on::timestamp at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan');
    v_end:=(v_goal.due_on+1)::timestamp at time zone coalesce(nullif(v_goal.timezone,''),'Africa/Abidjan');

    if v_goal.goal_type='sales_count' then
      select count(*)::numeric into v_progress
      from public.sales s
      where s.organization_id=v_goal.organization_id and s.location_id=v_goal.location_id
        and s.status='completed' and s.sold_at>=v_start and s.sold_at<v_end;
    elsif v_goal.goal_type='sales_revenue' then
      v_currency:=v_goal.base_currency;
      v_exponent:=case when v_currency in ('XOF','XAF') then 0 else 2 end;
      select coalesce(sum(s.total_minor),0)::numeric/power(10::numeric,v_exponent) into v_progress
      from public.sales s
      where s.organization_id=v_goal.organization_id and s.location_id=v_goal.location_id
        and s.status='completed' and s.currency=v_currency and s.sold_at>=v_start and s.sold_at<v_end;
    elsif v_goal.goal_type='expense_limit' then
      v_currency:=v_goal.base_currency;
      v_exponent:=case when v_currency in ('XOF','XAF') then 0 else 2 end;
      select coalesce(sum(e.amount_minor),0)::numeric/power(10::numeric,v_exponent) into v_progress
      from public.expenses e
      where e.organization_id=v_goal.organization_id and e.location_id=v_goal.location_id
        and e.currency=v_currency and e.expense_date between v_goal.starts_on and v_goal.due_on;
    elsif v_goal.goal_type='stock_quantity' then
      select coalesce(sum(greatest(il.quantity_on_hand-il.quantity_reserved,0)),0)::numeric into v_progress
      from public.inventory_levels il
      where il.organization_id=v_goal.organization_id and il.location_id=v_goal.location_id
        and il.product_id=v_goal.product_id;
    end if;

    v_progress:=coalesce(v_progress,0);
    v_status:=case when v_goal.goal_type<>'expense_limit' and v_progress>=v_goal.target_value
      then 'completed' else v_goal.status end;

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

create or replace function public.get_goal_performance_history(
  p_organization_id uuid,
  p_location_id uuid,
  p_user_id uuid,
  p_from_date date,
  p_to_date date
)
returns table(
  snapshot_date date,
  assigned_goals bigint,
  completed_goals bigint,
  completion_rate numeric,
  average_progress numeric
)
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if p_from_date is null or p_to_date is null or p_from_date>p_to_date
    or p_to_date>current_date then
    raise exception 'invalid_period' using errcode='22023';
  end if;
  if not private.can_access_location(p_location_id)
    or not private.has_permission(p_organization_id,'goals.read') then
    raise exception 'forbidden' using errcode='42501';
  end if;

  v_user_id:=coalesce(p_user_id,(select auth.uid()));
  if v_user_id<>(select auth.uid())
    and not private.has_permission(p_organization_id,'goals.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if not exists(
    select 1 from public.organization_members om
    where om.organization_id=p_organization_id and om.user_id=v_user_id and om.status='active'
  ) then
    raise exception 'member_not_active' using errcode='22023';
  end if;
  if not private.member_can_access_location(p_organization_id,v_user_id,p_location_id) then
    raise exception 'member_location_forbidden' using errcode='42501';
  end if;

  return query
  select s.snapshot_date,count(*)::bigint,
    count(*) filter(where s.status='completed')::bigint,
    case when count(*)=0 then 0
      else round(count(*) filter(where s.status='completed')::numeric/count(*)*100,1) end,
    round(avg(case when s.goal_type='expense_limit' then null
      else least(100,greatest(0,s.current_value/nullif(s.target_value,0)*100)) end),1)
  from public.goal_performance_snapshots s
  where s.organization_id=p_organization_id and s.location_id=p_location_id
    and s.user_id=v_user_id and s.snapshot_date between p_from_date and p_to_date
    and private.member_has_permission(p_organization_id,v_user_id,'goals.read')
    and (s.goal_type not in ('sales_count','sales_revenue') or private.member_has_permission(p_organization_id,v_user_id,'sales.read'))
    and (s.goal_type not in ('sales_revenue','expense_limit') or private.member_has_permission(p_organization_id,v_user_id,'finance.read'))
    and (s.goal_type<>'stock_quantity' or private.member_has_permission(p_organization_id,v_user_id,'stock.read'))
  group by s.snapshot_date
  order by s.snapshot_date;
end;
$function$;

revoke all on function public.get_goal_performance_history(uuid,uuid,uuid,date,date) from public,anon;
grant execute on function public.get_goal_performance_history(uuid,uuid,uuid,date,date) to authenticated,service_role;

select cron.schedule(
  'dailyflow-goal-performance-snapshots',
  '10 0 * * *',
  $job$select private.capture_goal_performance_snapshots();$job$
);

select private.capture_goal_performance_snapshots();

commit;
