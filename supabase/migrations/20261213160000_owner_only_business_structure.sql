-- Restrict structural business settings and establishment management to the legal owner.

-- Subscription details are confidential business/billing information.
drop policy if exists "organization members can read their subscription" on public.organization_subscriptions;
create policy "only organization owners can read their subscription"
  on public.organization_subscriptions
  for select
  to authenticated
  using (private.is_org_owner(organization_id));


-- Admin and manager roles remain operationally delegated; they do not own the company.

drop policy if exists "owners and admins can update organizations" on public.organizations;
create policy "only organization owners can update organization identity"
  on public.organizations
  for update
  to authenticated
  using (private.is_org_owner(id))
  with check (private.is_org_owner(id));

drop policy if exists "managers can create locations within plan or active add-on" on public.locations;
create policy "only organization owners can create locations within plan or active add-on"
  on public.locations
  for insert
  to authenticated
  with check (
    private.is_org_owner(organization_id)
    and is_primary = false
    and (
      (
        subscription_id is null
        and private.can_add_org_location(organization_id)
      )
      or (
        subscription_id is not null
        and exists (
          select 1
          from public.location_addon_subscriptions s
          where s.id = locations.subscription_id
            and s.organization_id = locations.organization_id
            and s.status = 'active'
            and s.current_period_end > now()
        )
      )
    )
  );

drop policy if exists "managers can update locations" on public.locations;
create policy "only organization owners can update locations"
  on public.locations
  for update
  to authenticated
  using (private.is_org_owner(organization_id))
  with check (private.is_org_owner(organization_id));

-- Keep the plan-limit helper aligned with the owner-only structural rule.
create or replace function private.can_add_org_location(p_organization_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_max_locations integer;
  v_active_locations integer;
begin
  if (select auth.uid()) is null
     or p_organization_id is null
     or not private.is_org_owner(p_organization_id) then
    return false;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id::text, 0)
  );

  select
    case
      when s.status in ('active', 'trialing')
       and (s.current_period_end is null or s.current_period_end > now())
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
  into v_active_locations
  from public.locations l
  where l.organization_id = p_organization_id
    and l.is_active = true;

  return v_active_locations < v_max_locations;
end;
$function$;

revoke all on function private.can_add_org_location(uuid) from public, anon;
grant execute on function private.can_add_org_location(uuid) to authenticated;

comment on policy "only organization owners can update organization identity" on public.organizations is
  'Only the legal organization owner can change company identity, country, currency, or timezone.';
comment on policy "only organization owners can update locations" on public.locations is
  'Only the legal organization owner can modify establishment structure and identity.';
