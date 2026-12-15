-- Count all included locations, including inactive ones, so disabling a site
-- cannot be used to bypass the plan limit. Paid add-on locations remain separate.

create or replace function private.can_add_org_location(p_organization_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_max_locations integer;
  v_included_locations integer;
begin
  if (select auth.uid()) is null
     or p_organization_id is null
     or not private.can_manage_org(p_organization_id) then
    return false;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id::text, 0)
  );

  select
    case
      when s.status in ('active', 'trialing')
       and (
         s.plan_code = 'free'
         or (
           s.current_period_end is not null
           and s.current_period_end > now()
         )
       )
      then coalesce(s.max_locations_override, p.max_locations)
      else 2
    end
  into v_max_locations
  from public.organizations o
  left join public.organization_subscriptions s on s.organization_id = o.id
  left join public.subscription_plans p on p.code = s.plan_code
  where o.id = p_organization_id;

  if v_max_locations is null then
    return false;
  end if;

  select count(*)::integer
  into v_included_locations
  from public.locations l
  where l.organization_id = p_organization_id
    and l.subscription_id is null;

  return v_included_locations < v_max_locations;
end;
$function$;
