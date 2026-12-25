create or replace function public.archive_organization_custom_role(
  p_organization_id uuid,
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

  update public.organization_custom_roles
     set is_active = false,
         updated_at = now()
   where id = p_custom_role_id
     and organization_id = p_organization_id
     and is_active = true;

  if not found then
    raise exception 'custom grade not found or already archived' using errcode = 'P0002';
  end if;
end;
$function$;

revoke all on function public.archive_organization_custom_role(uuid,uuid) from public, anon;
grant execute on function public.archive_organization_custom_role(uuid,uuid) to authenticated;
