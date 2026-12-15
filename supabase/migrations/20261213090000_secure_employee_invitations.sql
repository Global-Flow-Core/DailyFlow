-- Secure, one-time employee invitation lifecycle.
create table public.invitation_locations (
  invitation_id uuid not null references public.invitations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (invitation_id, location_id),
  foreign key (location_id, organization_id)
    references public.locations(id, organization_id) on delete cascade
);

create index invitation_locations_location_idx
  on public.invitation_locations(organization_id, location_id);

alter table public.invitation_locations enable row level security;
revoke all on public.invitation_locations from public, anon, authenticated;

create or replace function public.create_employee_invitation(
  p_organization_id uuid,
  p_email text,
  p_role_id uuid,
  p_token_hash text,
  p_location_ids uuid[],
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
  v_role_code text;
  v_location_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id, 'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_email is null or length(trim(p_email)) not between 3 and 320
     or p_token_hash is null or length(p_token_hash) <> 64
     or p_token_hash !~ '^[a-f0-9]{64}$'
     or p_expires_at is null or p_expires_at <= now()
     or p_expires_at > now() + interval '8 days'
     or p_location_ids is null or cardinality(p_location_ids) not between 1 and 20 then
    raise exception 'invalid_invitation' using errcode='22023';
  end if;

  select code into v_role_code from public.roles where id=p_role_id;
  if v_role_code is null or v_role_code='owner'
     or (v_role_code='admin' and not private.is_org_owner(p_organization_id)) then
    raise exception 'invalid_invitation_role' using errcode='42501';
  end if;

  select count(distinct requested.location_id)::integer into v_location_count
  from unnest(p_location_ids) as requested(location_id)
  join public.locations l on l.id=requested.location_id
    and l.organization_id=p_organization_id and l.is_active=true
  where private.can_access_location(l.id);
  if v_location_count <> cardinality(p_location_ids) then
    raise exception 'invalid_invitation_locations' using errcode='42501';
  end if;

  if exists (
    select 1 from public.organization_members m
    join auth.users u on u.id=m.user_id
    where m.organization_id=p_organization_id and lower(u.email)=lower(trim(p_email))
  ) then
    raise exception 'member_already_exists' using errcode='23505';
  end if;

  update public.invitations
    set status='revoked'
    where organization_id=p_organization_id
      and lower(email)=lower(trim(p_email)) and status='pending';

  insert into public.invitations(
    organization_id,email,role_id,token_hash,invited_by,expires_at
  ) values (
    p_organization_id,lower(trim(p_email)),p_role_id,p_token_hash,
    (select auth.uid()),p_expires_at
  ) returning id into v_id;

  insert into public.invitation_locations(invitation_id,organization_id,location_id)
  select v_id,p_organization_id,requested.location_id
  from unnest(p_location_ids) as requested(location_id);

  return v_id;
end;
$function$;

create or replace function public.accept_employee_invitation(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_invitation public.invitations%rowtype;
  v_user_email text;
  v_member_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if p_token_hash is null or length(p_token_hash) <> 64
     or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_or_expired_invitation' using errcode='22023';
  end if;

  select lower(email) into v_user_email
  from auth.users where id=(select auth.uid());

  select * into v_invitation
  from public.invitations
  where token_hash=p_token_hash
  for update;

  if not found or v_invitation.status <> 'pending'
     or v_invitation.expires_at <= now()
     or lower(v_invitation.email) <> v_user_email then
    raise exception 'invalid_or_expired_invitation' using errcode='42501';
  end if;

  if exists (
    select 1 from public.organization_members
    where organization_id=v_invitation.organization_id
      and user_id=(select auth.uid())
  ) then
    raise exception 'member_already_exists' using errcode='23505';
  end if;

  if not exists (
    select 1 from public.invitation_locations
    where invitation_id=v_invitation.id
  ) then
    raise exception 'invalid_or_expired_invitation' using errcode='42501';
  end if;

  insert into public.organization_members(
    organization_id,user_id,role_id,status,joined_at
  ) values (
    v_invitation.organization_id,(select auth.uid()),v_invitation.role_id,'active',now()
  ) returning id into v_member_id;

  insert into public.member_locations(organization_id,member_id,location_id)
  select v_invitation.organization_id,v_member_id,il.location_id
  from public.invitation_locations il
  join public.locations l on l.id=il.location_id
    and l.organization_id=il.organization_id and l.is_active=true
  where il.invitation_id=v_invitation.id;

  if not exists (
    select 1 from public.member_locations where member_id=v_member_id
  ) then
    raise exception 'invitation_locations_unavailable' using errcode='42501';
  end if;

  update public.invitations
  set status='accepted',accepted_at=now()
  where id=v_invitation.id;

  return v_invitation.organization_id;
end;
$function$;

create or replace function public.revoke_employee_invitation(
  p_organization_id uuid,
  p_invitation_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  update public.invitations
  set status='revoked'
  where id=p_invitation_id and organization_id=p_organization_id and status='pending';
  if not found then
    raise exception 'invitation_not_found' using errcode='P0002';
  end if;
end;
$function$;

revoke all on function public.create_employee_invitation(uuid,text,uuid,text,uuid[],timestamptz) from public,anon;
revoke all on function public.accept_employee_invitation(text) from public,anon;
revoke all on function public.revoke_employee_invitation(uuid,uuid) from public,anon;
grant execute on function public.create_employee_invitation(uuid,text,uuid,text,uuid[],timestamptz) to authenticated;
grant execute on function public.accept_employee_invitation(text) to authenticated;
grant execute on function public.revoke_employee_invitation(uuid,uuid) to authenticated;
