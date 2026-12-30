-- Enforce the live Supabase Auth session on every organization/permission
-- helper used by RLS. A still-valid JWT must not retain table access after
-- its auth.sessions row is revoked or expires.
create or replace function private.is_org_owner(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.has_active_auth_session()
    and exists (
      select 1
      from public.organizations o
      where o.id = p_organization_id
        and o.owner_user_id = (select auth.uid())
    );
$function$;

create or replace function private.is_org_member(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.has_active_auth_session()
    and (
      private.is_org_owner(p_organization_id)
      or exists (
        select 1
        from public.organization_members m
        where m.organization_id = p_organization_id
          and m.user_id = (select auth.uid())
          and m.status = 'active'
      )
    );
$function$;

create or replace function private.can_manage_org(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.has_active_auth_session()
    and (
      private.is_org_owner(p_organization_id)
      or exists (
        select 1
        from public.organization_members m
        join public.roles r on r.id = m.role_id
        where m.organization_id = p_organization_id
          and m.user_id = (select auth.uid())
          and m.status = 'active'
          and r.code in ('owner','admin')
      )
    );
$function$;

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
  select private.has_active_auth_session()
    and (
      private.is_org_owner(p_organization_id)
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
            when m.custom_role_id is not null then exists (
              select 1
              from public.organization_custom_role_permissions crp
              join public.permissions p on p.id = crp.permission_id
              join public.organization_custom_roles cr
                on cr.id = crp.custom_role_id
               and cr.organization_id = crp.organization_id
              where crp.organization_id = m.organization_id
                and crp.custom_role_id = m.custom_role_id
                and cr.is_active = true
                and (
                  p.code = p_permission_code
                  or (
                    p_permission_code in ('finance.read','finances.read')
                    and p.code in ('finance.read','finances.read')
                  )
                )
            )
            when exists (
              select 1
              from public.organization_role_permission_configs c
              where c.organization_id = m.organization_id
                and c.role_id = m.role_id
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
      )
    );
$function$;

create or replace function private.can_access_location(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.has_active_auth_session()
    and exists (
      select 1
      from public.locations l
      where l.id = p_location_id
        and (
          private.can_manage_org(l.organization_id)
          or (
            l.is_active = true
            and exists (
              select 1
              from public.member_locations ml
              join public.organization_members m
                on m.id = ml.member_id
               and m.organization_id = ml.organization_id
              where ml.location_id = l.id
                and m.user_id = (select auth.uid())
                and m.status = 'active'
            )
          )
        )
    );
$function$;

create or replace function private.is_active_org_member(
  p_organization_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select (
      (select auth.uid()) is null
      or (
        p_user_id = (select auth.uid())
        and private.has_active_auth_session()
      )
    )
    and (
      exists (
        select 1
        from public.organizations o
        where o.id = p_organization_id
          and o.owner_user_id = p_user_id
      )
      or exists (
        select 1
        from public.organization_members m
        where m.organization_id = p_organization_id
          and m.user_id = p_user_id
          and m.status = 'active'
      )
    );
$function$;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.has_active_auth_session()
    and private.current_platform_admin_level() is not null;
$function$;
