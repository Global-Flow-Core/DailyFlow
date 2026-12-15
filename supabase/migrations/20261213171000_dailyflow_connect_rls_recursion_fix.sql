-- Remove recursive RLS policy evaluation from DailyFlow Connect membership checks.
begin;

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
    select 1 from public.communication_space_members sm
    where sm.space_id=p_space_id
      and sm.user_id=p_user_id
      and sm.left_at is null
  );
$function$;

revoke all on function private.is_communication_space_member(uuid,uuid) from public, anon;
grant execute on function private.is_communication_space_member(uuid,uuid) to authenticated;

drop policy if exists communication_spaces_member_read on public.communication_spaces;
create policy communication_spaces_member_read on public.communication_spaces
for select to authenticated using (
  private.is_communication_space_member(id,(select auth.uid()))
);

drop policy if exists communication_space_members_self_read on public.communication_space_members;
create policy communication_space_members_self_read on public.communication_space_members
for select to authenticated using (
  user_id=(select auth.uid())
  or private.is_communication_space_member(space_id,(select auth.uid()))
);

drop policy if exists communication_messages_member_read on public.communication_messages;
create policy communication_messages_member_read on public.communication_messages
for select to authenticated using (
  private.is_communication_space_member(space_id,(select auth.uid()))
);

drop policy if exists communication_messages_member_send on public.communication_messages;
create policy communication_messages_member_send on public.communication_messages
for insert to authenticated with check (
  sender_id=(select auth.uid())
  and private.is_communication_space_member(space_id,(select auth.uid()))
);

drop policy if exists communication_receipts_member_read on public.communication_message_receipts;
create policy communication_receipts_member_read on public.communication_message_receipts
for select to authenticated using (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.communication_messages m
    where m.id=communication_message_receipts.message_id
      and m.organization_id=communication_message_receipts.organization_id
      and private.is_communication_space_member(m.space_id,(select auth.uid()))
  )
);

drop policy if exists communication_receipts_self_insert on public.communication_message_receipts;
create policy communication_receipts_self_insert on public.communication_message_receipts
for insert to authenticated with check (
  user_id=(select auth.uid())
  and exists (
    select 1 from public.communication_messages m
    where m.id=communication_message_receipts.message_id
      and m.organization_id=communication_message_receipts.organization_id
      and private.is_communication_space_member(m.space_id,(select auth.uid()))
  )
);

drop policy if exists communication_polls_member_read on public.communication_polls;
create policy communication_polls_member_read on public.communication_polls
for select to authenticated using (
  private.is_communication_space_member(space_id,(select auth.uid()))
);

drop policy if exists communication_poll_options_member_read on public.communication_poll_options;
create policy communication_poll_options_member_read on public.communication_poll_options
for select to authenticated using (
  exists (
    select 1 from public.communication_polls p
    where p.id=communication_poll_options.poll_id
      and p.organization_id=communication_poll_options.organization_id
      and private.is_communication_space_member(p.space_id,(select auth.uid()))
  )
);

drop policy if exists communication_poll_votes_member_read on public.communication_poll_votes;
create policy communication_poll_votes_member_read on public.communication_poll_votes
for select to authenticated using (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.communication_polls p
    where p.id=communication_poll_votes.poll_id
      and p.organization_id=communication_poll_votes.organization_id
      and private.is_communication_space_member(p.space_id,(select auth.uid()))
  )
);

drop policy if exists communication_poll_votes_member_insert on public.communication_poll_votes;
create policy communication_poll_votes_member_insert on public.communication_poll_votes
for insert to authenticated with check (
  user_id=(select auth.uid())
  and exists (
    select 1 from public.communication_polls p
    where p.id=communication_poll_votes.poll_id
      and p.organization_id=communication_poll_votes.organization_id
      and private.is_communication_space_member(p.space_id,(select auth.uid()))
      and (p.closes_at is null or p.closes_at > now())
  )
);

commit;
