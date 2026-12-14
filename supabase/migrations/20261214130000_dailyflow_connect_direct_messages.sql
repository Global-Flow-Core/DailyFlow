-- DailyFlow Connect: private one-to-one conversations.
-- A direct space always has exactly two active participants; no manager is auto-added.
begin;

alter table public.communication_spaces
  drop constraint if exists communication_spaces_space_type_check;
alter table public.communication_spaces
  add constraint communication_spaces_space_type_check
  check (space_type in ('announcement','group','direct'));

create or replace function public.list_communication_direct_recipients(
  p_organization_id uuid
) returns table(user_id uuid, role_label text)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null
     or not private.has_permission(p_organization_id,'connect.read')
     or not exists (
       select 1 from public.organization_members om
       where om.organization_id=p_organization_id
         and om.user_id=(select auth.uid()) and om.status='active'
     ) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  return query
  select om.user_id, coalesce(r.name, 'Membre')::text
  from public.organization_members om
  left join public.roles r on r.id=om.role_id
  where om.organization_id=p_organization_id
    and om.status='active'
    and om.user_id is distinct from (select auth.uid())
  order by coalesce(r.name, 'Membre'), om.created_at
  limit 200;
end;
$function$;

create or replace function public.create_communication_direct_space(
  p_organization_id uuid,
  p_recipient_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_space_id uuid;
begin
  if v_user_id is null or p_recipient_id is null or p_recipient_id=v_user_id then
    raise exception 'invalid_participants' using errcode='22023';
  end if;

  if not private.has_permission(p_organization_id,'connect.read')
     or not exists (
       select 1 from public.organization_members om
       where om.organization_id=p_organization_id
         and om.user_id=v_user_id and om.status='active'
     ) or not exists (
    select 1 from public.organization_members om
    where om.organization_id=p_organization_id
      and om.user_id=p_recipient_id and om.status='active'
  ) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  -- Serialize creation for this organization/user pair to avoid duplicate threads
  -- when both participants open the conversation at nearly the same time.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_organization_id::text || ':' ||
      least(v_user_id::text,p_recipient_id::text) || ':' ||
      greatest(v_user_id::text,p_recipient_id::text),
      0
    )
  );

  -- Reuse the existing one-to-one space; never create duplicate private threads.
  select s.id into v_space_id
  from public.communication_spaces s
  join public.communication_space_members mine
    on mine.space_id=s.id and mine.organization_id=s.organization_id
    and mine.user_id=v_user_id and mine.left_at is null
  join public.communication_space_members peer
    on peer.space_id=s.id and peer.organization_id=s.organization_id
    and peer.user_id=p_recipient_id and peer.left_at is null
  where s.organization_id=p_organization_id
    and s.space_type='direct' and s.archived_at is null
    and (
      select count(*) from public.communication_space_members active_members
      where active_members.space_id=s.id and active_members.left_at is null
    )=2
  limit 1;

  if v_space_id is not null then
    return v_space_id;
  end if;

  insert into public.communication_spaces(
    organization_id,location_id,space_type,title,description,created_by
  ) values (
    p_organization_id,null,'direct','Conversation privée',null,v_user_id
  ) returning id into v_space_id;

  insert into public.communication_space_members(organization_id,space_id,user_id)
  values
    (p_organization_id,v_space_id,v_user_id),
    (p_organization_id,v_space_id,p_recipient_id);

  return v_space_id;
end;
$function$;

-- Direct conversations are not group-poll channels.
create or replace function public.create_communication_poll(
  p_organization_id uuid,
  p_space_id uuid,
  p_question text,
  p_options text[],
  p_closes_at timestamptz,
  p_results_visibility text,
  p_allow_vote_change boolean
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_poll_id uuid;
  v_option text;
  v_order smallint := 0;
begin
  if (select auth.uid()) is null
     or not private.is_communication_space_member(p_space_id,(select auth.uid())) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if not exists (
    select 1 from public.communication_spaces s
    where s.id=p_space_id and s.organization_id=p_organization_id
      and s.archived_at is null and s.space_type in ('group','announcement')
  ) then
    raise exception 'poll_not_allowed_in_space' using errcode='42501';
  end if;
  if p_question is null or length(btrim(p_question)) not between 5 and 500
     or p_options is null or cardinality(p_options) not between 2 and 10
     or p_results_visibility not in ('after_vote','after_close')
     or (p_closes_at is not null and p_closes_at <= now()) then
    raise exception 'invalid_poll' using errcode='22023';
  end if;
  if exists (
    select 1 from unnest(p_options) o
    where length(btrim(o)) not between 1 and 160
  ) or (select count(distinct lower(btrim(o))) from unnest(p_options) o) <> cardinality(p_options) then
    raise exception 'invalid_poll_options' using errcode='22023';
  end if;

  insert into public.communication_polls(
    organization_id,space_id,created_by,question,closes_at,
    results_visibility,allow_vote_change
  ) values (
    p_organization_id,p_space_id,(select auth.uid()),btrim(p_question),
    p_closes_at,p_results_visibility,coalesce(p_allow_vote_change,false)
  ) returning id into v_poll_id;

  foreach v_option in array p_options loop
    insert into public.communication_poll_options(
      organization_id,poll_id,label,sort_order
    ) values (p_organization_id,v_poll_id,btrim(v_option),v_order);
    v_order := v_order + 1;
  end loop;

  insert into public.communication_notifications(
    organization_id,recipient_id,space_id,notification_type
  )
  select p_organization_id,sm.user_id,p_space_id,'new_poll'
  from public.communication_space_members sm
  join public.organization_members om
    on om.organization_id=sm.organization_id and om.user_id=sm.user_id
  where sm.space_id=p_space_id and sm.organization_id=p_organization_id
    and sm.left_at is null and om.status='active'
    and private.has_permission(p_organization_id,'connect.read')
    and sm.user_id is distinct from (select auth.uid());

  return v_poll_id;
end;
$function$;

revoke all on function public.list_communication_direct_recipients(uuid) from public,anon;
revoke all on function public.create_communication_direct_space(uuid,uuid) from public,anon;
grant execute on function public.list_communication_direct_recipients(uuid) to authenticated;
grant execute on function public.create_communication_direct_space(uuid,uuid) to authenticated;


-- Keep suspended or removed organization members out of all Connect spaces,
-- including direct conversations and their unread notifications.
create or replace function private.is_communication_space_member(
  p_space_id uuid,
  p_user_id uuid
) returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.communication_space_members sm
    join public.communication_spaces s
      on s.id=sm.space_id and s.organization_id=sm.organization_id
    join public.organization_members om
      on om.organization_id=s.organization_id and om.user_id=sm.user_id
    where sm.space_id=p_space_id
      and sm.user_id=p_user_id
      and sm.left_at is null
      and om.status='active'
      and private.has_permission(s.organization_id,'connect.read')
      and s.archived_at is null
  );
$function$;

-- Only active members with Connect access receive message notifications.
create or replace function private.notify_communication_space_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.communication_notifications(
    organization_id,recipient_id,space_id,message_id,notification_type
  )
  select new.organization_id,sm.user_id,new.space_id,new.id,
    case when s.space_type='announcement' then 'announcement' else 'new_message' end
  from public.communication_space_members sm
  join public.communication_spaces s
    on s.id=sm.space_id and s.organization_id=sm.organization_id
  join public.organization_members om
    on om.organization_id=sm.organization_id and om.user_id=sm.user_id
  where sm.space_id=new.space_id
    and sm.organization_id=new.organization_id
    and sm.left_at is null
    and om.status='active'
    and private.has_permission(new.organization_id,'connect.read')
    and sm.user_id is distinct from new.sender_id;
  return new;
end;
$function$;

revoke all on function private.notify_communication_space_members() from public, anon, authenticated;

drop policy if exists communication_notifications_recipient_read on public.communication_notifications;
create policy communication_notifications_recipient_read
on public.communication_notifications for select to authenticated
using (
  recipient_id=(select auth.uid())
  and private.has_permission(communication_notifications.organization_id,'connect.read')
  and exists (
    select 1 from public.organization_members om
    where om.organization_id=communication_notifications.organization_id
      and om.user_id=(select auth.uid()) and om.status='active'
  )
);

drop policy if exists communication_notifications_recipient_mark_read on public.communication_notifications;
create policy communication_notifications_recipient_mark_read
on public.communication_notifications for update to authenticated
using (
  recipient_id=(select auth.uid())
  and private.has_permission(communication_notifications.organization_id,'connect.read')
  and exists (
    select 1 from public.organization_members om
    where om.organization_id=communication_notifications.organization_id
      and om.user_id=(select auth.uid()) and om.status='active'
  )
)
with check (
  recipient_id=(select auth.uid())
  and private.has_permission(communication_notifications.organization_id,'connect.read')
  and exists (
    select 1 from public.organization_members om
    where om.organization_id=communication_notifications.organization_id
      and om.user_id=(select auth.uid()) and om.status='active'
  )
);

commit;
