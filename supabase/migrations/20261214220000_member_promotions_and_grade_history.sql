-- Employer-controlled member grade changes with an immutable activity record.
create or replace function public.promote_organization_member(
  p_organization_id uuid,
  p_member_id uuid,
  p_new_role_id uuid,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_role text;
  v_member public.organization_members%rowtype;
  v_new_role_code text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;

  if not private.has_permission(p_organization_id,'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;

  select r.code into v_actor_role
  from public.organization_members m
  join public.roles r on r.id=m.role_id
  where m.organization_id=p_organization_id
    and m.user_id=(select auth.uid())
    and m.status='active';

  if not private.is_org_owner(p_organization_id) and v_actor_role <> 'admin' then
    raise exception 'forbidden' using errcode='42501';
  end if;

  if p_notes is not null and length(trim(p_notes)) > 1000 then
    raise exception 'invalid_promotion' using errcode='22023';
  end if;

  select m.* into v_member
  from public.organization_members m
  where m.id=p_member_id and m.organization_id=p_organization_id
  for update;

  if not found or v_member.status <> 'active' then
    raise exception 'member_not_active' using errcode='P0002';
  end if;

  if v_member.user_id=(select auth.uid()) then
    raise exception 'self_promotion_not_allowed' using errcode='42501';
  end if;

  select r.code into v_new_role_code
  from public.roles r
  where r.id=p_new_role_id;

  if v_new_role_code is null or v_new_role_code='owner' then
    raise exception 'invalid_promotion_role' using errcode='22023';
  end if;

  if v_member.role_id=p_new_role_id then
    raise exception 'same_role' using errcode='22023';
  end if;

  if not private.is_org_owner(p_organization_id)
     and (v_actor_role <> 'admin' or v_new_role_code='admin') then
    raise exception 'forbidden' using errcode='42501';
  end if;

  if v_member.role_id=(select r.id from public.roles r where r.code='owner')
     or (v_member.role_id=(select r.id from public.roles r where r.code='admin')
         and not private.is_org_owner(p_organization_id)) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  perform set_config('app.member_promotion_notes',coalesce(nullif(trim(p_notes),''),''),true);

  update public.organization_members
  set role_id=p_new_role_id,updated_at=now()
  where id=p_member_id and organization_id=p_organization_id;
end;
$function$;

revoke all on function public.promote_organization_member(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.promote_organization_member(uuid,uuid,uuid,text) to authenticated;

-- A dedicated trigger records both the old and new grade, avoiding a generic
-- "access changed" entry that would hide the actual promotion.
create or replace function private.capture_member_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_org_id uuid;
  v_member_id uuid;
  v_actor_id uuid;
  v_old_role_name text;
  v_new_role_name text;
  v_summary text;
  v_event_type text;
  v_details jsonb;
begin
  v_org_id := case when tg_op='DELETE' then old.organization_id else new.organization_id end;
  v_member_id := case when tg_op='DELETE' then old.id else new.id end;
  v_actor_id := (select auth.uid());

  if tg_op='INSERT' then
    v_summary := 'Membre ajouté à l’entreprise';
    v_event_type := 'organization_members.insert';
    v_details := jsonb_build_object('new_role_id',new.role_id,'status',new.status);
  elsif tg_op='DELETE' then
    v_summary := 'Membre supprimé';
    v_event_type := 'organization_members.delete';
    v_details := jsonb_build_object('old_role_id',old.role_id,'status',old.status);
  elsif old.role_id is distinct from new.role_id then
    select name into v_old_role_name from public.roles where id=old.role_id;
    select name into v_new_role_name from public.roles where id=new.role_id;
    v_summary := 'Promotion / changement de grade';
    v_event_type := 'organization_members.promoted';
    v_details := jsonb_strip_nulls(jsonb_build_object(
      'old_role_id',old.role_id,'new_role_id',new.role_id,
      'old_role',v_old_role_name,'new_role',v_new_role_name,
      'notes',nullif(current_setting('app.member_promotion_notes',true),''),
      'status',new.status
    ));
  elsif old.status is distinct from new.status and new.status='terminated' then
    v_summary := 'Départ d’un membre enregistré';
    v_event_type := 'organization_members.terminated';
    v_details := jsonb_strip_nulls(jsonb_build_object(
      'role_id',new.role_id,'status',new.status,
      'departure_reason',new.departure_reason,'departure_date',new.departure_date
    ));
  else
    v_summary := 'Accès d’un membre modifié';
    v_event_type := 'organization_members.updated';
    v_details := jsonb_build_object('role_id',new.role_id,'status',new.status);
  end if;

  insert into public.activity_events(
    organization_id,actor_id,event_type,entity_type,entity_id,
    summary,visibility,details
  ) values (
    v_org_id,v_actor_id,v_event_type,'organization_members',v_member_id,
    v_summary,'management',coalesce(v_details,'{}'::jsonb)
  );

  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

revoke all on function private.capture_member_activity_event() from public,anon,authenticated;
drop trigger if exists activity_capture_members on public.organization_members;
create trigger activity_capture_members
after insert or update or delete on public.organization_members
for each row execute function private.capture_member_activity_event();
