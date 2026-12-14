-- Tighten DailyFlow Connect announcement publishing.
-- Group spaces remain collaborative; official announcement spaces require members.manage.
-- Development branch only. Apply only after isolated RLS tests.
begin;

drop policy if exists communication_messages_member_send on public.communication_messages;
create policy communication_messages_member_send
on public.communication_messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and private.is_communication_space_member(space_id, (select auth.uid()))
  and exists (
    select 1
    from public.communication_spaces s
    where s.id = communication_messages.space_id
      and s.organization_id = communication_messages.organization_id
      and s.archived_at is null
      and (
        s.space_type <> 'announcement'
        or private.has_permission(s.organization_id, 'members.manage')
      )
  )
);

commit;
