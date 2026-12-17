-- Normalize the singular/plural finance read permission codes.
-- Existing SQL routines use both identifiers; treat them as one authorization.
insert into public.role_permissions(role_id,permission_id)
select rp.role_id, canonical.id
from public.role_permissions rp
join public.permissions legacy on legacy.id=rp.permission_id and legacy.code='finance.read'
join public.permissions canonical on canonical.code='finances.read'
where not exists (
  select 1 from public.role_permissions current_grant
  where current_grant.role_id=rp.role_id and current_grant.permission_id=canonical.id
);
delete from public.role_permissions rp
using public.permissions legacy
where rp.permission_id=legacy.id and legacy.code='finance.read';

insert into public.organization_role_permissions(organization_id,role_id,permission_id)
select rp.organization_id,rp.role_id,canonical.id
from public.organization_role_permissions rp
join public.permissions legacy on legacy.id=rp.permission_id and legacy.code='finance.read'
join public.permissions canonical on canonical.code='finances.read'
where not exists (
  select 1 from public.organization_role_permissions current_grant
  where current_grant.organization_id=rp.organization_id
    and current_grant.role_id=rp.role_id
    and current_grant.permission_id=canonical.id
);
delete from public.organization_role_permissions rp
using public.permissions legacy
where rp.permission_id=legacy.id and legacy.code='finance.read';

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
  select
    private.is_org_owner(p_organization_id)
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
        and (
          (
            exists (
              select 1 from public.organization_role_permission_configs c
              where c.organization_id = m.organization_id and c.role_id = m.role_id
            )
            and exists (
              select 1 from public.organization_role_permissions rp
              where rp.organization_id = m.organization_id
                and rp.role_id = m.role_id
                and rp.permission_id = p.id
            )
          )
          or
          (
            not exists (
              select 1 from public.organization_role_permission_configs c
              where c.organization_id = m.organization_id and c.role_id = m.role_id
            )
            and exists (
              select 1 from public.role_permissions rp
              where rp.role_id = m.role_id and rp.permission_id = p.id
            )
          )
        )
    );
$function$;

create or replace function private.member_has_permission(
  p_organization_id uuid,
  p_user_id uuid,
  p_permission_code text
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select
    exists (
      select 1 from public.organizations o
      where o.id = p_organization_id and o.owner_user_id = p_user_id
    )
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
        and m.user_id = p_user_id
        and m.status = 'active'
        and (
          (
            exists (
              select 1 from public.organization_role_permission_configs c
              where c.organization_id = p_organization_id and c.role_id = m.role_id
            )
            and exists (
              select 1 from public.organization_role_permissions rp
              where rp.organization_id = p_organization_id
                and rp.role_id = m.role_id and rp.permission_id = p.id
            )
          )
          or
          (
            not exists (
              select 1 from public.organization_role_permission_configs c
              where c.organization_id = p_organization_id and c.role_id = m.role_id
            )
            and exists (
              select 1 from public.role_permissions rp
              where rp.role_id = m.role_id and rp.permission_id = p.id
            )
          )
        )
    );
$function$;
