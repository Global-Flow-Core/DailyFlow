-- Apply per-member permission overrides consistently in database/RLS checks.
-- A member-level deny/grant takes precedence over the role baseline.
create or replace function private.has_permission(
  p_organization_id uuid,
  p_permission_code text
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
select private.is_org_owner(p_organization_id)
or exists (
  select 1
  from public.organization_members m
  join public.permissions p
    on p.code = p_permission_code
    or (
      p_permission_code in ('finance.read','finances.read')
      and p.code in ('finance.read','finances.read')
    )
  where m.organization_id = p_organization_id
    and m.user_id = (select auth.uid())
    and m.status = 'active'
    and case
      when exists (
        select 1
        from public.organization_member_permission_overrides o
        where o.organization_id = m.organization_id
          and o.member_id = m.id
          and o.permission_id = p.id
          and o.effect = 'deny'
      ) then false
      when exists (
        select 1
        from public.organization_member_permission_overrides o
        where o.organization_id = m.organization_id
          and o.member_id = m.id
          and o.permission_id = p.id
          and o.effect = 'grant'
      ) then true
      when exists (
        select 1
        from public.organization_role_permission_configs c
        where c.organization_id = m.organization_id
          and c.role_id = m.role_id
      ) then exists (
        select 1
        from public.organization_role_permissions rp
        where rp.organization_id = m.organization_id
          and rp.role_id = m.role_id
          and rp.permission_id = p.id
      )
      else exists (
        select 1
        from public.role_permissions rp
        where rp.role_id = m.role_id
          and rp.permission_id = p.id
      )
    end
);
$function$;

revoke execute on function private.has_permission(uuid,text) from public, anon;
grant execute on function private.has_permission(uuid,text) to authenticated, service_role;
