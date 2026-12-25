create or replace function public.get_task_analytics_period_comparison(
  p_organization_id uuid,
  p_location_id uuid,
  p_days integer default 30,
  p_timezone text default 'Africa/Abidjan'
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_days integer := greatest(7, least(coalesce(p_days, 30), 90));
  v_timezone text;
  v_today date;
  v_current_start timestamptz;
  v_current_end timestamptz;
  v_previous_start timestamptz;
  v_previous_end timestamptz;
  v_result jsonb;
begin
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
  select z.name into v_timezone from pg_catalog.pg_timezone_names z where z.name = p_timezone limit 1;
  v_timezone := coalesce(v_timezone, 'Africa/Abidjan');
  v_today := (now() at time zone v_timezone)::date;
  v_current_start := ((v_today - (v_days - 1))::timestamp at time zone v_timezone);
  v_current_end := ((v_today + 1)::timestamp at time zone v_timezone);
  v_previous_start := ((v_today - (2 * v_days - 1))::timestamp at time zone v_timezone);
  v_previous_end := v_current_start;
  with periods as (
    select
      count(*) filter (where t.created_at >= v_current_start and t.created_at < v_current_end and t.status <> 'cancelled') as current_created,
      count(*) filter (where t.completed_at >= v_current_start and t.completed_at < v_current_end and t.status <> 'cancelled') as current_completed,
      count(*) filter (where t.created_at >= v_previous_start and t.created_at < v_previous_end and t.status <> 'cancelled') as previous_created,
      count(*) filter (where t.completed_at >= v_previous_start and t.completed_at < v_previous_end and t.status <> 'cancelled') as previous_completed
    from public.tasks t
    where t.organization_id = p_organization_id and t.location_id = p_location_id
      and ((t.created_at >= v_previous_start and t.created_at < v_current_end)
        or (t.completed_at >= v_previous_start and t.completed_at < v_current_end))
  )
  select jsonb_build_object(
    'days', v_days,
    'current', jsonb_build_object('created', current_created, 'completed', current_completed),
    'previous', jsonb_build_object('created', previous_created, 'completed', previous_completed),
    'change', jsonb_build_object(
      'created_percent', case when previous_created = 0 then null else round((current_created - previous_created)::numeric * 100 / previous_created, 1) end,
      'completed_percent', case when previous_completed = 0 then null else round((current_completed - previous_completed)::numeric * 100 / previous_completed, 1) end
    )
  ) into v_result from periods;
  return coalesce(v_result, '{}'::jsonb);
end;
$function$;
revoke all on function public.get_task_analytics_period_comparison(uuid, uuid, integer, text) from public, anon;
grant execute on function public.get_task_analytics_period_comparison(uuid, uuid, integer, text) to authenticated;
