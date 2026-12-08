-- DailyFlow Phase 1B: multi-tenant company and establishment foundation.
-- Applied to Supabase project mimwarcjyhqfliuuzawz.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  constraint roles_code_format check (code ~ '^[a-z][a-z0-9_]*$')
);
create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  constraint permissions_code_format check (code ~ '^[a-z][a-z0-9_.]*$')
);
create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 160),
  legal_name text,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  country_code char(2) not null,
  base_currency char(3) not null check (base_currency in ('XOF','XAF','NGN','GHS','KES','USD','EUR')),
  timezone text not null default 'Africa/Abidjan',
  status text not null default 'active' check (status in ('active','suspended','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  status text not null default 'active' check (status in ('invited','active','suspended')),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id),
  unique (id, organization_id)
);
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 160),
  code text not null,
  address_line text,
  city text,
  region text,
  country_code char(2) not null,
  timezone text,
  is_primary boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id),
  constraint locations_code_format check (code ~ '^[A-Za-z0-9_-]{2,32}$')
);
create unique index locations_one_primary_per_org
  on public.locations (organization_id) where is_primary;
create table public.member_locations (
  organization_id uuid not null,
  member_id uuid not null,
  location_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (member_id, location_id),
  foreign key (member_id, organization_id)
    references public.organization_members(id, organization_id) on delete cascade,
  foreign key (location_id, organization_id)
    references public.locations(id, organization_id) on delete cascade
);
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (length(trim(email)) between 3 and 320),
  role_id uuid not null references public.roles(id) on delete restrict,
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.organization_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_settings_object check (jsonb_typeof(settings) = 'object')
);

create index organizations_owner_idx on public.organizations(owner_user_id);
create index organization_members_user_idx on public.organization_members(user_id, status);
create index organization_members_org_idx on public.organization_members(organization_id, status);
create index locations_org_active_idx on public.locations(organization_id, is_active);
create index member_locations_location_idx on public.member_locations(location_id);
create index invitations_org_status_idx on public.invitations(organization_id, status);
create index invitations_email_idx on public.invitations(lower(email));

insert into public.roles (code, name, description) values
 ('owner','Propriétaire','Contrôle complet de l’entreprise et de ses établissements'),
 ('admin','Administrateur','Gestion de l’entreprise, des membres et des établissements'),
 ('manager','Responsable','Gestion opérationnelle selon les permissions accordées'),
 ('employee','Employé','Accès opérationnel limité aux établissements autorisés'),
 ('viewer','Lecteur','Consultation des informations autorisées')
on conflict (code) do nothing;
insert into public.permissions (code, name, description) values
 ('organization.read','Consulter l’entreprise','Voir les informations de l’entreprise'),
 ('organization.manage','Gérer l’entreprise','Modifier les paramètres de l’entreprise'),
 ('locations.read','Consulter les établissements','Voir les établissements autorisés'),
 ('locations.manage','Gérer les établissements','Créer et modifier les établissements'),
 ('members.read','Consulter les membres','Voir les membres de l’entreprise'),
 ('members.manage','Gérer les membres','Inviter et gérer les membres'),
 ('sales.read','Consulter les ventes','Voir les ventes'),
 ('sales.manage','Gérer les ventes','Créer et modifier les ventes'),
 ('inventory.read','Consulter les stocks','Voir les stocks'),
 ('inventory.manage','Gérer les stocks','Gérer les mouvements de stock'),
 ('finance.read','Consulter les finances','Voir les données financières'),
 ('finance.manage','Gérer les finances','Gérer les opérations financières'),
 ('reports.read','Consulter les rapports','Voir les rapports')
on conflict (code) do nothing;
insert into public.role_permissions (role_id, permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='owner' on conflict do nothing;
insert into public.role_permissions (role_id, permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='admin' and p.code <> 'organization.manage' on conflict do nothing;
insert into public.role_permissions (role_id, permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='manager' and p.code in
 ('organization.read','locations.read','members.read','sales.read','sales.manage','inventory.read','inventory.manage','finance.read','reports.read')
on conflict do nothing;
insert into public.role_permissions (role_id, permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='employee' and p.code in
 ('organization.read','locations.read','sales.read','sales.manage','inventory.read')
on conflict do nothing;
insert into public.role_permissions (role_id, permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='viewer' and p.code in
 ('organization.read','locations.read','members.read','sales.read','inventory.read','finance.read','reports.read')
on conflict do nothing;

create or replace function private.is_org_owner(p_organization_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists (select 1 from public.organizations o
  where o.id=p_organization_id and o.owner_user_id=(select auth.uid()));
$$;
create or replace function private.is_org_member(p_organization_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select private.is_org_owner(p_organization_id) or exists (
  select 1 from public.organization_members m
  where m.organization_id=p_organization_id and m.user_id=(select auth.uid()) and m.status='active');
$$;
create or replace function private.can_manage_org(p_organization_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select private.is_org_owner(p_organization_id) or exists (
  select 1 from public.organization_members m join public.roles r on r.id=m.role_id
  where m.organization_id=p_organization_id and m.user_id=(select auth.uid())
    and m.status='active' and r.code in ('owner','admin'));
$$;
create or replace function private.can_access_location(p_location_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists (select 1 from public.locations l where l.id=p_location_id and (
  private.can_manage_org(l.organization_id) or exists (
   select 1 from public.member_locations ml
   join public.organization_members m on m.id=ml.member_id and m.organization_id=ml.organization_id
   where ml.location_id=l.id and m.user_id=(select auth.uid()) and m.status='active')));
$$;
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin new.updated_at=now(); return new; end;
$$;
revoke all on all functions in schema private from public, anon;
grant execute on function private.is_org_owner(uuid) to authenticated;
grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.can_manage_org(uuid) to authenticated;
grant execute on function private.can_access_location(uuid) to authenticated;

create trigger organizations_set_updated_at before update on public.organizations
for each row execute function private.set_updated_at();
create trigger organization_members_set_updated_at before update on public.organization_members
for each row execute function private.set_updated_at();
create trigger locations_set_updated_at before update on public.locations
for each row execute function private.set_updated_at();
create trigger organization_settings_set_updated_at before update on public.organization_settings
for each row execute function private.set_updated_at();

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.locations enable row level security;
alter table public.member_locations enable row level security;
alter table public.invitations enable row level security;
alter table public.organization_settings enable row level security;

create policy "authenticated can read roles" on public.roles for select to authenticated using (true);
create policy "authenticated can read permissions" on public.permissions for select to authenticated using (true);
create policy "authenticated can read role permissions" on public.role_permissions for select to authenticated using (true);
create policy "members can read their organizations" on public.organizations for select to authenticated
using (private.is_org_member(id));
create policy "authenticated users can create organizations they own" on public.organizations for insert to authenticated
with check (owner_user_id=(select auth.uid()));
create policy "owners and admins can update organizations" on public.organizations for update to authenticated
using (private.can_manage_org(id)) with check (private.can_manage_org(id));

create policy "members can read organization members" on public.organization_members for select to authenticated
using (private.is_org_member(organization_id));
create policy "managers can add organization members" on public.organization_members for insert to authenticated
with check (private.can_manage_org(organization_id)
 and (role_id <> (select id from public.roles where code='owner') or private.is_org_owner(organization_id)));
create policy "managers can update organization members" on public.organization_members for update to authenticated
using (private.can_manage_org(organization_id))
with check (private.can_manage_org(organization_id)
 and (role_id <> (select id from public.roles where code='owner') or private.is_org_owner(organization_id)));

create policy "members can read permitted locations" on public.locations for select to authenticated
using (private.is_org_member(organization_id) and private.can_access_location(id));
create policy "managers can create locations" on public.locations for insert to authenticated
with check (private.can_manage_org(organization_id));
create policy "managers can update locations" on public.locations for update to authenticated
using (private.can_manage_org(organization_id)) with check (private.can_manage_org(organization_id));

create policy "members can read their location assignments" on public.member_locations for select to authenticated
using (private.can_manage_org(organization_id) or exists (
 select 1 from public.organization_members m where m.id=member_id
 and m.user_id=(select auth.uid()) and m.status='active'));
create policy "managers can assign member locations" on public.member_locations for insert to authenticated
with check (private.can_manage_org(organization_id));
create policy "managers can update member location assignments" on public.member_locations for update to authenticated
using (private.can_manage_org(organization_id)) with check (private.can_manage_org(organization_id));

create policy "managers can read invitations" on public.invitations for select to authenticated
using (private.can_manage_org(organization_id));
create policy "managers can create invitations" on public.invitations for insert to authenticated
with check (private.can_manage_org(organization_id) and invited_by=(select auth.uid())
 and role_id <> (select id from public.roles where code='owner'));
create policy "managers can update invitations" on public.invitations for update to authenticated
using (private.can_manage_org(organization_id))
with check (private.can_manage_org(organization_id)
 and (role_id <> (select id from public.roles where code='owner') or private.is_org_owner(organization_id)));

create policy "members can read organization settings" on public.organization_settings for select to authenticated
using (private.is_org_member(organization_id));
create policy "managers can create organization settings" on public.organization_settings for insert to authenticated
with check (private.can_manage_org(organization_id));
create policy "managers can update organization settings" on public.organization_settings for update to authenticated
using (private.can_manage_org(organization_id)) with check (private.can_manage_org(organization_id));

grant usage on schema public to authenticated;
grant select on public.roles, public.permissions, public.role_permissions to authenticated;
grant select, insert, update on public.organizations, public.organization_members, public.locations,
 public.member_locations, public.invitations, public.organization_settings to authenticated;
