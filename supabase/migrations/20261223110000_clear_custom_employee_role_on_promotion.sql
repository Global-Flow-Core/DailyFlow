create or replace function public.promote_organization_member(
  p_organization_id uuid,
  p_member_id uuid,
  p_new_role_id uuid,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path=''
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
  set role_id=p_new_role_id,
      custom_role_id=case when v_new_role_code='employee' then custom_role_id else null end,
      updated_at=now()
  where id=p_member_id and organization_id=p_organization_id;
end;
$function$;

revoke all on function public.promote_organization_member(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.promote_organization_member(uuid,uuid,uuid,text) to authenticated;
