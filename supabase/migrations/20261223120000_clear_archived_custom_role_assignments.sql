create or replace function public.archive_organization_custom_role(
  p_organization_id uuid,
  p_custom_role_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role public.organization_custom_roles%rowtype;
begin
  if (select auth.uid()) is null or not private.is_org_owner(p_organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select cr.* into v_role
  from public.organization_custom_roles cr
  where cr.id = p_custom_role_id
    and cr.organization_id = p_organization_id
    and cr.is_active = true
  for update;

  if not found then
    raise exception 'custom grade not found or already archived' using errcode = 'P0002';
  end if;

  update public.organization_members
     set custom_role_id = null,
         updated_at = now()
   where organization_id = p_organization_id
     and custom_role_id = p_custom_role_id
     and status = 'active';

  update public.organization_custom_roles
     set is_active = false,
         updated_at = now()
   where id = p_custom_role_id
     and organization_id = p_organization_id
     and is_active = true;
end;
$function$;

revoke all on function public.archive_organization_custom_role(uuid, uuid) from public, anon;
grant execute on function public.archive_organization_custom_role(uuid, uuid) to authenticated;
