create or replace function public.assign_organization_custom_role(
  p_organization_id uuid,
  p_member_id uuid,
  p_custom_role_id uuid
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not private.is_org_owner(p_organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_custom_role_id is not null and not exists (
    select 1 from public.organization_custom_roles cr
    where cr.id=p_custom_role_id and cr.organization_id=p_organization_id and cr.is_active=true
  ) then
    raise exception 'custom grade unavailable' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.organization_members m
    join public.roles r on r.id=m.role_id
    where m.id=p_member_id and m.organization_id=p_organization_id
      and m.status='active' and r.code='employee'
  ) then
    raise exception 'only active employee memberships can change custom grades' using errcode = '22023';
  end if;
  update public.organization_members set custom_role_id=p_custom_role_id
   where id=p_member_id and organization_id=p_organization_id and status='active';
end;
$function$;
revoke all on function public.assign_organization_custom_role(uuid,uuid,uuid) from public,anon;
grant execute on function public.assign_organization_custom_role(uuid,uuid,uuid) to authenticated;
