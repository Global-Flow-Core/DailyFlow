-- Scope customer feedback reads and status changes to establishments the member can access.
drop policy if exists customer_feedback_read on public.customer_feedback;
create policy customer_feedback_read
  on public.customer_feedback
  for select to authenticated
  using (
    (
      private.has_permission(organization_id, 'feedback.read')
      or private.has_permission(organization_id, 'feedback.manage')
    )
    and (location_id is null or private.can_access_location(location_id))
  );

create or replace function public.update_customer_feedback_status(
  p_feedback_id uuid,
  p_organization_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_location_id uuid;
begin
  if auth.uid() is null
    or not private.has_permission(p_organization_id, 'feedback.manage') then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if p_status not in ('new', 'in_progress', 'resolved') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;

  select cf.location_id into v_location_id
  from public.customer_feedback cf
  where cf.id = p_feedback_id
    and cf.organization_id = p_organization_id;

  if not found then
    raise exception 'Feedback not found' using errcode = 'P0002';
  end if;

  if v_location_id is not null and not private.can_access_location(v_location_id) then
    raise exception 'Not authorized for this establishment' using errcode = '42501';
  end if;

  update public.customer_feedback
    set status = p_status, updated_at = now()
  where id = p_feedback_id and organization_id = p_organization_id;
end;
$function$;
