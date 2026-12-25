create or replace function private.can_access_location(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations l
    where l.id=p_location_id
      and (
        private.can_manage_org(l.organization_id)
        or (
          l.is_active = true
          and exists (
            select 1
            from public.member_locations ml
            join public.organization_members m
              on m.id=ml.member_id
             and m.organization_id=ml.organization_id
            where ml.location_id=l.id
              and m.user_id=(select auth.uid())
              and m.status='active'
          )
        )
      )
  );
$function$;

create or replace function public.remove_member_location_assignment(
  p_organization_id uuid,
  p_member_id uuid,
  p_location_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_role text;
  v_target_role text;
  v_remaining_active_locations integer;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.can_manage_org(p_organization_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  select r.code into v_actor_role
  from public.organization_members m
  join public.roles r on r.id=m.role_id
  where m.organization_id=p_organization_id
    and m.user_id=(select auth.uid())
    and m.status='active';

  select r.code into v_target_role
  from public.organization_members m
  join public.roles r on r.id=m.role_id
  where m.id=p_member_id
    and m.organization_id=p_organization_id
    and m.status='active'
  for update of m;
  if not found then
    raise exception 'member_not_active' using errcode='P0002';
  end if;

  if v_target_role='owner' then
    raise exception 'owner_location_assignment_immutable' using errcode='42501';
  end if;
  if v_target_role='admin' and v_actor_role <> 'owner' then
    raise exception 'admin_location_assignment_requires_owner' using errcode='42501';
  end if;

  perform 1 from public.locations l
  where l.id=p_location_id and l.organization_id=p_organization_id
  for update;
  if not found then
    raise exception 'location_not_found' using errcode='P0002';
  end if;

  perform 1 from public.member_locations ml
  where ml.organization_id=p_organization_id
    and ml.member_id=p_member_id and ml.location_id=p_location_id
  for update;
  if not found then
    raise exception 'assignment_not_found' using errcode='P0002';
  end if;

  select count(*) into v_remaining_active_locations
  from public.member_locations ml
  join public.locations l
    on l.id=ml.location_id and l.organization_id=ml.organization_id
  where ml.organization_id=p_organization_id
    and ml.member_id=p_member_id
    and ml.location_id <> p_location_id
    and l.is_active=true;

  if v_remaining_active_locations=0 then
    raise exception 'member_must_keep_one_location' using errcode='22023';
  end if;

  delete from public.member_locations
  where organization_id=p_organization_id
    and member_id=p_member_id
    and location_id=p_location_id;
end;
$function$;

revoke all on function public.remove_member_location_assignment(uuid,uuid,uuid) from public, anon;
grant execute on function public.remove_member_location_assignment(uuid,uuid,uuid) to authenticated;
