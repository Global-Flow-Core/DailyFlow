-- Require Connect access in addition to member-management rights for Connect administration.
create or replace function public.create_communication_space(
  p_organization_id uuid,p_location_id uuid,p_space_type text,p_title text,p_description text,p_member_ids uuid[]
) returns uuid language plpgsql security definer set search_path = ''
as $function$
declare v_space_id uuid; v_owner_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_permission(p_organization_id,'connect.read')
     or not private.has_permission(p_organization_id,'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_space_type not in ('announcement','group')
     or length(btrim(coalesce(p_title,''))) not between 2 and 120
     or coalesce(cardinality(p_member_ids),0) not between 1 and 100 then
    raise exception 'invalid_communication_space' using errcode='22023';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.locations l where l.id=p_location_id
      and l.organization_id=p_organization_id and l.is_active and private.can_access_location(l.id)
  ) then raise exception 'invalid_location' using errcode='42501'; end if;
  insert into public.communication_spaces(organization_id,location_id,space_type,title,description,created_by)
  values(p_organization_id,p_location_id,p_space_type,btrim(p_title),
    nullif(btrim(coalesce(p_description,'')),''),(select auth.uid())) returning id into v_space_id;
  select owner_user_id into v_owner_id from public.organizations where id=p_organization_id;
  insert into public.communication_space_members(organization_id,space_id,user_id)
  values(p_organization_id,v_space_id,(select auth.uid())) on conflict do nothing;
  if v_owner_id is not null then
    insert into public.communication_space_members(organization_id,space_id,user_id)
    values(p_organization_id,v_space_id,v_owner_id) on conflict do nothing;
  end if;
  if exists (
    select 1 from unnest(p_member_ids) requested(user_id)
    where not exists(select 1 from public.organization_members om
      where om.organization_id=p_organization_id and om.user_id=requested.user_id and om.status='active')
      and requested.user_id is distinct from v_owner_id
  ) then raise exception 'invalid_space_members' using errcode='42501'; end if;
  if p_location_id is not null and exists (
    select 1 from unnest(p_member_ids) requested(user_id)
    join public.organization_members om on om.organization_id=p_organization_id
      and om.user_id=requested.user_id and om.status='active'
    where not exists(select 1 from public.member_locations ml
      where ml.organization_id=p_organization_id and ml.member_id=om.id and ml.location_id=p_location_id)
  ) then raise exception 'member_not_assigned_to_location' using errcode='42501'; end if;
  insert into public.communication_space_members(organization_id,space_id,user_id)
  select p_organization_id,v_space_id,requested.user_id
  from (select distinct unnest(p_member_ids) as user_id) requested on conflict do nothing;
  return v_space_id;
end;
$function$;

create or replace function public.moderate_communication_message_report(
  p_organization_id uuid,p_report_id uuid,p_decision text
) returns void language plpgsql security definer set search_path = ''
as $function$
declare v_message_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_permission(p_organization_id,'connect.read')
     or not private.has_permission(p_organization_id,'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_decision not in ('reviewed','dismissed','message_removed') then
    raise exception 'invalid_decision' using errcode='22023';
  end if;
  select r.message_id into v_message_id from public.communication_message_reports r
  where r.id=p_report_id and r.organization_id=p_organization_id and r.status='open' for update;
  if v_message_id is null then raise exception 'report_not_found_or_closed' using errcode='P0002'; end if;
  if p_decision='message_removed' then
    update public.communication_messages set deleted_at=now()
    where id=v_message_id and organization_id=p_organization_id and deleted_at is null;
  end if;
  update public.communication_message_reports set status=p_decision,
    reviewed_by=(select auth.uid()),reviewed_at=now()
  where id=p_report_id and organization_id=p_organization_id;
end;
$function$;

drop policy if exists communication_message_reports_moderator_read on public.communication_message_reports;
create policy communication_message_reports_moderator_read
on public.communication_message_reports for select to authenticated
using (private.has_permission(organization_id,'connect.read')
  and private.has_permission(organization_id,'members.manage'));
