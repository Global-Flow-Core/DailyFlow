create or replace function public.get_task_analytics(
  p_organization_id uuid,
  p_days integer default 14,
  p_timezone text default 'Africa/Abidjan'
)
returns table(activity_date date, location_id uuid, location_name text, created_count bigint, completed_count bigint, overdue_count bigint)
language sql stable security invoker set search_path = ''
as $function$
  with settings as (
    select greatest(7, least(coalesce(p_days, 14), 90)) as days,
      case when p_timezone is not null and length(p_timezone) between 1 and 64 then p_timezone else 'Africa/Abidjan' end as tz
  ),
  dates as (
    select generate_series(
      (timezone((select tz from settings), now()))::date - ((select days from settings) - 1),
      (timezone((select tz from settings), now()))::date, interval '1 day'
    )::date as activity_date
  ),
  accessible_locations as (
    select l.id, l.name from public.locations l
    where l.organization_id = p_organization_id and private.can_access_location(l.id)
  )
  select d.activity_date, loc.id, loc.name,
    count(t.id) filter (where (t.created_at at time zone (select tz from settings))::date = d.activity_date),
    count(t.id) filter (where t.completed_at is not null and (t.completed_at at time zone (select tz from settings))::date = d.activity_date),
    count(t.id) filter (
      where t.due_at is not null
        and t.due_at < ((d.activity_date + 1)::timestamp at time zone (select tz from settings))
        and t.created_at < ((d.activity_date + 1)::timestamp at time zone (select tz from settings))
        and (t.completed_at is null or t.completed_at >= ((d.activity_date + 1)::timestamp at time zone (select tz from settings)))
        and t.status <> 'cancelled'
    )
  from dates d cross join accessible_locations loc
  left join public.tasks t
    on t.organization_id = p_organization_id and t.location_id = loc.id
   and t.created_at < ((d.activity_date + 1)::timestamp at time zone (select tz from settings))
   and (
     (t.created_at at time zone (select tz from settings))::date = d.activity_date
     or (t.completed_at is not null and (t.completed_at at time zone (select tz from settings))::date = d.activity_date)
     or (t.due_at is not null
       and t.due_at < ((d.activity_date + 1)::timestamp at time zone (select tz from settings))
       and (t.completed_at is null or t.completed_at >= ((d.activity_date + 1)::timestamp at time zone (select tz from settings)))
       and t.status <> 'cancelled')
   )
  where private.has_permission(p_organization_id, 'tasks.read')
  group by d.activity_date, loc.id, loc.name
  order by d.activity_date, loc.name;
$function$;
revoke all on function public.get_task_analytics(uuid, integer, text) from public, anon;
grant execute on function public.get_task_analytics(uuid, integer, text) to authenticated;