-- Apply per-member permission overrides consistently in database/RLS checks.
-- Denials take precedence over grants for aliases such as finance.read/finances.read.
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
  where m.organization_id = p_organization_id
    and m.user_id = (select auth.uid())
    and m.status = 'active'
    and case
      when exists (
        select 1
        from public.organization_member_permission_overrides o
        join public.permissions p on p.id = o.permission_id
        where o.organization_id = m.organization_id
          and o.member_id = m.id
          and o.effect = 'deny'
          and (
            p.code = p_permission_code
            or (
              p_permission_code in ('finance.read','finances.read')
              and p.code in ('finance.read','finances.read')
            )
          )
      ) then false
      when exists (
        select 1
        from public.organization_member_permission_overrides o
        join public.permissions p on p.id = o.permission_id
        where o.organization_id = m.organization_id
          and o.member_id = m.id
          and o.effect = 'grant'
          and (
            p.code = p_permission_code
            or (
              p_permission_code in ('finance.read','finances.read')
              and p.code in ('finance.read','finances.read')
            )
          )
      ) then true
      when exists (
        select 1 from public.organization_role_permission_configs c
        where c.organization_id = m.organization_id and c.role_id = m.role_id
      ) then exists (
        select 1
        from public.organization_role_permissions rp
        join public.permissions p on p.id = rp.permission_id
        where rp.organization_id = m.organization_id
          and rp.role_id = m.role_id
          and (
            p.code = p_permission_code
            or (
              p_permission_code in ('finance.read','finances.read')
              and p.code in ('finance.read','finances.read')
            )
          )
      )
      else exists (
        select 1
        from public.role_permissions rp
        join public.permissions p on p.id = rp.permission_id
        where rp.role_id = m.role_id
          and (
            p.code = p_permission_code
            or (
              p_permission_code in ('finance.read','finances.read')
              and p.code in ('finance.read','finances.read')
            )
          )
      )
    end
);
$function$;

revoke execute on function private.has_permission(uuid,text) from public, anon;
grant execute on function private.has_permission(uuid,text) to authenticated, service_role;
