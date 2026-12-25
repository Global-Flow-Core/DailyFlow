-- Enforce establishment scope for calendar updates and deletions as well as reads.
drop policy if exists calendar_events_update on public.calendar_events;
create policy calendar_events_update on public.calendar_events
for update to authenticated
using (
  private.is_active_org_member(organization_id,(select auth.uid()))
  and (location_id is null or private.can_access_location(location_id))
  and (
    private.has_permission(organization_id,'calendar.manage')
    or (created_by=(select auth.uid()) and visibility='personal')
  )
)
with check (
  private.is_active_org_member(organization_id,(select auth.uid()))
  and (location_id is null or private.can_access_location(location_id))
  and (
    private.has_permission(organization_id,'calendar.manage')
    or (created_by=(select auth.uid()) and visibility='personal' and assigned_user_id is null)
  )
);

drop policy if exists calendar_events_delete on public.calendar_events;
create policy calendar_events_delete on public.calendar_events
for delete to authenticated
using (
  private.is_active_org_member(organization_id,(select auth.uid()))
  and (location_id is null or private.can_access_location(location_id))
  and (
    private.has_permission(organization_id,'calendar.manage')
    or (created_by=(select auth.uid()) and visibility='personal')
  )
);

comment on policy calendar_events_update on public.calendar_events is
  'Only active organization members with access to the event location may update; calendar.manage or own personal event required.';
comment on policy calendar_events_delete on public.calendar_events is
  'Only active organization members with access to the event location may delete; calendar.manage or own personal event required.';
