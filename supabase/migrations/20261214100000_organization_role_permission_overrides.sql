-- Organization-scoped role permission overrides.
-- Development branch only. Do not apply to the active Supabase project until isolated testing is available.
--
-- The existing role_permissions table is global. Editing it from one company would
-- therefore change the defaults for every company. These tables add per-organization
-- overrides while preserving global defaults until an owner customizes a role.

create table if not exists public.organization_role_permission_configs (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  customized_at timestamptz not null default now(),
  customized_by uuid not null references auth.users(id) on delete restrict,
  primary key (organization_id, role_id)
);

create table if not exists public.organization_role_permissions (
  organization_id uuid not null,
  role_id uuid not null,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organization_id, role_id, permission_id),
  foreign key (organization_id, role_id)
    references public.organization_role_permission_configs(organization_id, role_id)
    on delete cascade
);

create index if not exists organization_role_permissions_permission_idx
  on public.organization_role_permissions(permission_id);

alter table public.organization_role_permission_configs enable row level security;
alter table public.organization_role_permissions enable row level security;

drop policy if exists "Organization owners can read role permission configs"
  on public.organization_role_permission_configs;
create policy "Organization owners can read role permission configs"
  on public.organization_role_permission_configs
  for select to authenticated
  using (
    private.is_org_owner(organization_id)
    or exists (
      select 1
      from public.organization_members m
      where m.organization_id = organization_role_permission_configs.organization_id
        and m.role_id = organization_role_permission_configs.role_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
    )
  );

drop policy if exists "Organization owners can read role permission overrides"
  on public.organization_role_permissions;
create policy "Organization owners can read role permission overrides"
  on public.organization_role_permissions
  for select to authenticated
  using (
    private.is_org_owner(organization_id)
    or exists (
      select 1
      from public.organization_members m
      where m.organization_id = organization_role_permissions.organization_id
        and m.role_id = organization_role_permissions.role_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
    )
  );

revoke all on public.organization_role_permission_configs from anon, authenticated;
revoke all on public.organization_role_permissions from anon, authenticated;
grant select on public.organization_role_permission_configs to authenticated;
grant select on public.organization_role_permissions to authenticated;

create or replace function public.save_organization_role_permissions(
  p_organization_id uuid,
  p_role_id uuid,
  p_permission_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_role_code text;
  v_permission_count integer;
  v_distinct_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not private.is_org_owner(p_organization_id) then
    raise exception 'Only the organization owner can customize role permissions' using errcode = '42501';
  end if;

  select r.code into v_role_code
  from public.roles r
  where r.id = p_role_id;

  if v_role_code is null then
    raise exception 'Role not found' using errcode = '22023';
  end if;

  if v_role_code = 'owner' then
    raise exception 'The owner role cannot be customized' using errcode = '42501';
  end if;

  if coalesce(array_length(p_permission_ids, 1), 0) > 250 then
    raise exception 'Too many permissions supplied' using errcode = '22023';
  end if;

  select count(*), count(distinct permission_id)
    into v_permission_count, v_distinct_count
  from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id);

  if v_permission_count <> v_distinct_count then
    raise exception 'Duplicate permission identifiers are not allowed' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id)
    left join public.permissions p on p.id = requested.permission_id
    where p.id is null
  ) then
    raise exception 'One or more permissions do not exist' using errcode = '22023';
  end if;

  insert into public.organization_role_permission_configs (
    organization_id, role_id, customized_at, customized_by
  )
  values (p_organization_id, p_role_id, now(), auth.uid())
  on conflict (organization_id, role_id)
  do update set customized_at = excluded.customized_at,
                customized_by = excluded.customized_by;

  delete from public.organization_role_permissions
  where organization_id = p_organization_id
    and role_id = p_role_id;

  insert into public.organization_role_permissions (
    organization_id, role_id, permission_id
  )
  select p_organization_id, p_role_id, requested.permission_id
  from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id);
end;
$function$;

revoke all on function public.save_organization_role_permissions(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.save_organization_role_permissions(uuid, uuid, uuid[]) to authenticated;

-- Keep existing defaults for untouched roles; once customized, the organization's
-- explicit grant set becomes authoritative for that role.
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
      join public.permissions p on p.code = p_permission_code
      where m.organization_id = p_organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and (
          (
            exists (
              select 1
              from public.organization_role_permission_configs c
              where c.organization_id = m.organization_id
                and c.role_id = m.role_id
            )
            and exists (
              select 1
              from public.organization_role_permissions rp
              where rp.organization_id = m.organization_id
                and rp.role_id = m.role_id
                and rp.permission_id = p.id
            )
          )
          or
          (
            not exists (
              select 1
              from public.organization_role_permission_configs c
              where c.organization_id = m.organization_id
                and c.role_id = m.role_id
            )
            and exists (
              select 1
              from public.role_permissions rp
              where rp.role_id = m.role_id
                and rp.permission_id = p.id
            )
          )
        )
    );
$function$;

comment on table public.organization_role_permission_configs is
  'Marks a role as customized for one organization; absence means use global role defaults.';
comment on table public.organization_role_permissions is
  'Explicit permission grants for a customized role within one organization.';
