-- DailyFlow Connect: in-app notifications and privacy-preserving poll operations.
begin;

create table public.communication_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid not null,
  message_id uuid,
  notification_type text not null check (notification_type in ('new_message','new_poll','announcement')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  foreign key (space_id, organization_id)
    references public.communication_spaces(id, organization_id) on delete cascade,
  foreign key (message_id, organization_id)
    references public.communication_messages(id, organization_id) on delete cascade
);

create index communication_notifications_recipient_idx
  on public.communication_notifications(recipient_id, created_at desc)
  where read_at is null;

alter table public.communication_notifications enable row level security;
revoke all on public.communication_notifications from public, anon, authenticated;
grant select, update on public.communication_notifications to authenticated;

create policy communication_notifications_recipient_read
on public.communication_notifications for select to authenticated
using (recipient_id=(select auth.uid()));

create policy communication_notifications_recipient_mark_read
on public.communication_notifications for update to authenticated
using (recipient_id=(select auth.uid()))
with check (recipient_id=(select auth.uid()));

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
  where sm.space_id=new.space_id
    and sm.organization_id=new.organization_id
    and sm.left_at is null
    and sm.user_id is distinct from new.sender_id;
  return new;
end;
$function$;

revoke all on function private.notify_communication_space_members() from public, anon, authenticated;

drop trigger if exists communication_message_notify_members on public.communication_messages;
create trigger communication_message_notify_members
after insert on public.communication_messages
for each row execute function private.notify_communication_space_members();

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
  if not exists (
    select 1 from public.communication_spaces s
    where s.id=p_space_id and s.organization_id=p_organization_id
      and s.archived_at is null
  ) then
    raise exception 'space_not_found' using errcode='P0002';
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
  where sm.space_id=p_space_id and sm.organization_id=p_organization_id
    and sm.left_at is null and sm.user_id is distinct from (select auth.uid());

  return v_poll_id;
end;
$function$;

create or replace function public.get_communication_poll_results(p_poll_id uuid)
returns table(option_id uuid, option_label text, vote_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_visibility text;
  v_closes_at timestamptz;
  v_space_id uuid;
begin
  select p.results_visibility,p.closes_at,p.space_id
    into v_visibility,v_closes_at,v_space_id
  from public.communication_polls p where p.id=p_poll_id;
  if v_space_id is null
     or not private.is_communication_space_member(v_space_id,(select auth.uid())) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if v_visibility='after_close' and v_closes_at is not null and v_closes_at > now() then
    raise exception 'poll_results_not_available' using errcode='42501';
  end if;
  if v_visibility='after_vote' and not exists (
    select 1 from public.communication_poll_votes v
    where v.poll_id=p_poll_id and v.user_id=(select auth.uid())
  ) then
    raise exception 'vote_before_results' using errcode='42501';
  end if;
  return query
    select o.id,o.label,count(v.user_id)
    from public.communication_poll_options o
    left join public.communication_poll_votes v
      on v.option_id=o.id and v.poll_id=o.poll_id
    where o.poll_id=p_poll_id
    group by o.id,o.label,o.sort_order
    order by o.sort_order;
end;
$function$;

-- Votes are private by default. Results are exposed only as aggregates through the RPC above.
drop policy if exists communication_poll_votes_member_read on public.communication_poll_votes;
create policy communication_poll_votes_self_read on public.communication_poll_votes
for select to authenticated using (user_id=(select auth.uid()));

revoke all on function public.create_communication_poll(uuid,uuid,text,text[],timestamptz,text,boolean) from public, anon;
revoke all on function public.get_communication_poll_results(uuid) from public, anon;
grant execute on function public.create_communication_poll(uuid,uuid,text,text[],timestamptz,text,boolean) to authenticated;
grant execute on function public.get_communication_poll_results(uuid) to authenticated;

commit;
