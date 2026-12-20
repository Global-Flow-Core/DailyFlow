-- Organization-scoped custom grade catalog. Membership assignment is intentionally a later migration.
create table if not exists public.organization_custom_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 80),
  code text not null check (code ~ '^[a-z][a-z0-9_]{1,47}$'),
  description text,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code),
  unique (organization_id, id)
);

create table if not exists public.organization_custom_role_permissions (
  organization_id uuid not null,
  custom_role_id uuid not null,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organization_id, custom_role_id, permission_id),
  constraint organization_custom_role_permissions_role_fk
    foreign key (organization_id, custom_role_id)
    references public.organization_custom_roles(organization_id, id) on delete cascade
);

create index if not exists organization_custom_roles_org_active_idx
  on public.organization_custom_roles (organization_id, is_active, name);
create index if not exists organization_custom_role_permissions_permission_idx
  on public.organization_custom_role_permissions (permission_id);

alter table public.organization_custom_roles enable row level security;
alter table public.organization_custom_role_permissions enable row level security;

drop policy if exists organization_custom_roles_owner_all on public.organization_custom_roles;
create policy organization_custom_roles_owner_all
  on public.organization_custom_roles for all to authenticated
  using (private.is_org_owner(organization_id))
  with check (private.is_org_owner(organization_id));

drop policy if exists organization_custom_role_permissions_owner_all on public.organization_custom_role_permissions;
create policy organization_custom_role_permissions_owner_all
  on public.organization_custom_role_permissions for all to authenticated
  using (private.is_org_owner(organization_id))
  with check (
    private.is_org_owner(organization_id)
    and exists (
      select 1 from public.organization_custom_roles r
      where r.id = custom_role_id
        and r.organization_id = organization_id
        and r.is_active = true
    )
  );

grant select, insert, update, delete on public.organization_custom_roles to authenticated;
grant select, insert, update, delete on public.organization_custom_role_permissions to authenticated;

comment on table public.organization_custom_roles is
  'Custom employee grades scoped to one organization; not yet assignable to members until the permission resolver migration.';
comment on table public.organization_custom_role_permissions is
  'Permission catalog for organization-scoped custom grades; owner-managed only.';
