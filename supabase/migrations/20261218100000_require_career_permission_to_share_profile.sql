-- A career profile may only be shared by a linked employee who has personal career access.
create or replace function private.share_employee_career_profile_internal(
  p_target_organization_id uuid,
  p_expires_in_days integer default 90
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;

  if p_expires_in_days not in (30, 90, 180) then
    raise exception 'invalid_share_duration' using errcode='22023';
  end if;

  if not exists (
    select 1
    from public.employees e
    where e.user_id = (select auth.uid())
      and private.has_permission(e.organization_id, 'career.read')
  ) then
    raise exception 'career_read_permission_required' using errcode='42501';
  end if;

  if not exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_target_organization_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  ) and not exists (
    select 1
    from public.organizations o
    where o.id = p_target_organization_id
      and o.owner_user_id = (select auth.uid())
      and o.status = 'active'
  ) then
    raise exception 'target_organization_membership_required' using errcode='42501';
  end if;

  insert into public.employee_career_shares (
    employee_user_id, target_organization_id, expires_at, revoked_at, updated_at
  )
  values (
    (select auth.uid()), p_target_organization_id,
    now() + make_interval(days => p_expires_in_days), null, now()
  )
  on conflict (employee_user_id, target_organization_id)
  do update set
    granted_at = now(),
    expires_at = excluded.expires_at,
    revoked_at = null,
    updated_at = now();
end;
$function$;
