create or replace function public.get_task_operational_summary(
  p_organization_id uuid,
  p_location_id uuid,
  p_timezone text default 'Africa/Abidjan'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_today date;
  v_summary jsonb;
  v_can_manage boolean;
  v_timezone text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'tasks.read')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.locations l
    where l.id = p_location_id and l.organization_id = p_organization_id
  ) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;

  select z.name into v_timezone
  from pg_catalog.pg_timezone_names z
  where z.name = p_timezone
  limit 1;
  v_timezone := coalesce(v_timezone, 'Africa/Abidjan');
  v_today := (now() at time zone v_timezone)::date;
  v_can_manage := private.has_permission(p_organization_id, 'tasks.manage');

  select jsonb_build_object(
    'total_count', count(*) filter (where t.status <> 'cancelled'),
    'active_count', count(*) filter (where t.status not in ('completed', 'cancelled')),
    'completed_count', count(*) filter (where t.status = 'completed'),
    'overdue_count', count(*) filter (
      where t.status not in ('completed', 'cancelled')
        and t.due_at is not null
        and t.due_at < (v_today::timestamp at time zone v_timezone)
    ),
    'urgent_count', count(*) filter (
      where t.status not in ('completed', 'cancelled') and t.priority = 'urgent'
    ),
    'progress_average', coalesce(round(avg(t.progress) filter (where t.status <> 'cancelled'))::integer, 0),
    'assignees', case when v_can_manage then coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', grouped.assigned_to,
        'email', coalesce(nullif(u.email, ''), 'Compte DailyFlow'),
        'role_name', coalesce(r.name, 'Membre'),
        'count', grouped.active_count,
        'active_count', grouped.active_count,
        'completed_count', grouped.completed_count,
        'overdue_count', grouped.overdue_count,
        'total_count', grouped.active_count + grouped.completed_count,
        'completion_rate', case
          when grouped.active_count + grouped.completed_count = 0 then 0
          else round(grouped.completed_count::numeric * 100 /
            (grouped.active_count + grouped.completed_count))::integer
        end
      ) order by grouped.active_count desc, grouped.completed_count desc, u.email)
      from (
        select
          task.assigned_to,
          count(*) filter (where task.status not in ('completed', 'cancelled')) as active_count,
          count(*) filter (where task.status = 'completed') as completed_count,
          count(*) filter (
            where task.status not in ('completed', 'cancelled')
              and task.due_at is not null
              and task.due_at < (v_today::timestamp at time zone v_timezone)
          ) as overdue_count
        from public.tasks task
        where task.organization_id = p_organization_id
          and task.location_id = p_location_id
          and task.assigned_to is not null
          and task.status <> 'cancelled'
        group by task.assigned_to
        having count(*) filter (where task.status <> 'cancelled') > 0
      ) grouped
      join public.organization_members m
        on m.organization_id = p_organization_id
       and m.user_id = grouped.assigned_to and m.status = 'active'
      join auth.users u on u.id = grouped.assigned_to
      left join public.roles r on r.id = m.role_id
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  into v_summary
  from public.tasks t
  where t.organization_id = p_organization_id and t.location_id = p_location_id;

  return v_summary;
end;
$function$;

revoke all on function public.get_task_operational_summary(uuid, uuid, text) from public, anon;
grant execute on function public.get_task_operational_summary(uuid, uuid, text) to authenticated;
