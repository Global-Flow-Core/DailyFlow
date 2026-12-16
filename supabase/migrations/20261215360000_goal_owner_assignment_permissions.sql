-- Treat the organization owner as having the implicit full permission set.
begin;
create or replace function private.member_has_permission(
 p_organization_id uuid,p_user_id uuid,p_permission_code text
)
returns boolean language sql stable security definer set search_path=''
as $function$
 select
  exists(select 1 from public.organizations o where o.id=p_organization_id and o.owner_user_id=p_user_id)
  or exists(
   select 1
   from public.organization_members m
   join public.permissions p on p.code=p_permission_code
   where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active'
    and (
     (
      exists(select 1 from public.organization_role_permission_configs c
       where c.organization_id=p_organization_id and c.role_id=m.role_id)
      and exists(select 1 from public.organization_role_permissions rp
       where rp.organization_id=p_organization_id and rp.role_id=m.role_id and rp.permission_id=p.id)
     )
     or
     (
      not exists(select 1 from public.organization_role_permission_configs c
       where c.organization_id=p_organization_id and c.role_id=m.role_id)
      and exists(select 1 from public.role_permissions rp
       where rp.role_id=m.role_id and rp.permission_id=p.id)
     )
    )
  );
$function$;
revoke all on function private.member_has_permission(uuid,uuid,text) from public,anon,authenticated;
commit;
