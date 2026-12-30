-- Keep communication spaces, messages, and their notifications inside the member's accessible establishments.
create or replace function private.is_communication_space_member(
  p_space_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.communication_space_members sm
    join public.communication_spaces s
      on s.id = sm.space_id
     and s.organization_id = sm.organization_id
    join public.organization_members om
      on om.organization_id = s.organization_id
     and om.user_id = sm.user_id
    where sm.space_id = p_space_id
      and sm.user_id = p_user_id
      and sm.left_at is null
      and om.status = 'active'
      and private.has_permission(s.organization_id, 'connect.read')
      and (s.location_id is null or private.can_access_location(s.location_id))
      and s.archived_at is null
  );
$function$;

drop policy if exists communication_notifications_recipient_read on public.communication_notifications;
create policy communication_notifications_recipient_read
  on public.communication_notifications
  for select to authenticated
  using (
    recipient_id = (select auth.uid())
    and private.is_communication_space_member(space_id, (select auth.uid()))
    and exists (
      select 1
      from public.organization_members om
      where om.organization_id = communication_notifications.organization_id
        and om.user_id = (select auth.uid())
        and om.status = 'active'
    )
  );

drop policy if exists communication_notifications_recipient_mark_read on public.communication_notifications;
create policy communication_notifications_recipient_mark_read
  on public.communication_notifications
  for update to authenticated
  using (
    recipient_id = (select auth.uid())
    and private.is_communication_space_member(space_id, (select auth.uid()))
    and exists (
      select 1
      from public.organization_members om
      where om.organization_id = communication_notifications.organization_id
        and om.user_id = (select auth.uid())
        and om.status = 'active'
    )
  )
  with check (
    recipient_id = (select auth.uid())
    and private.is_communication_space_member(space_id, (select auth.uid()))
    and exists (
      select 1
      from public.organization_members om
      where om.organization_id = communication_notifications.organization_id
        and om.user_id = (select auth.uid())
        and om.status = 'active'
    )
  );
