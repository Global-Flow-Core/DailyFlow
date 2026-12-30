-- Attach custom grades to members and invitations while retaining role_id as the
-- compatibility/system baseline. A custom grade's permission set replaces that baseline.
alter table public.organization_members
  add column if not exists custom_role_id uuid;
alter table public.invitations
  add column if not exists custom_role_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='organization_members_custom_role_fk') then
    alter table public.organization_members
      add constraint organization_members_custom_role_fk
      foreign key (organization_id, custom_role_id)
      references public.organization_custom_roles(organization_id, id)
      on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname='invitations_custom_role_fk') then
    alter table public.invitations
      add constraint invitations_custom_role_fk
      foreign key (organization_id, custom_role_id)
      references public.organization_custom_roles(organization_id, id)
      on delete restrict;
  end if;
end $$;

create index if not exists organization_members_custom_role_idx
  on public.organization_members (organization_id, custom_role_id)
  where custom_role_id is not null;
create index if not exists invitations_custom_role_idx
  on public.invitations (organization_id, custom_role_id)
  where custom_role_id is not null;

-- Active members may read the grade definition needed by the application resolver.
-- Only the organization owner can mutate grades or permission rows.
drop policy if exists organization_custom_roles_member_read on public.organization_custom_roles;
create policy organization_custom_roles_member_read
  on public.organization_custom_roles for select to authenticated
  using (
    exists (
      select 1 from public.organization_members m
      where m.organization_id=organization_custom_roles.organization_id
        and m.user_id=(select auth.uid()) and m.status='active'
    )
  );

drop policy if exists organization_custom_role_permissions_member_read on public.organization_custom_role_permissions;
create policy organization_custom_role_permissions_member_read
  on public.organization_custom_role_permissions for select to authenticated
  using (
    exists (
      select 1 from public.organization_members m
      where m.organization_id=organization_custom_role_permissions.organization_id
        and m.user_id=(select auth.uid()) and m.status='active'
    )
  );

create or replace function private.has_permission(p_organization_id uuid, p_permission_code text)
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
 where m.organization_id=p_organization_id
   and m.user_id=(select auth.uid())
   and m.status='active'
   and case
    when exists (
      select 1 from public.organization_member_permission_overrides o
      join public.permissions p on p.id=o.permission_id
      where o.organization_id=m.organization_id and o.member_id=m.id
        and o.effect='deny'
        and (p.code=p_permission_code or (p_permission_code in ('finance.read','finances.read') and p.code in ('finance.read','finances.read')))
    ) then false
    when exists (
      select 1 from public.organization_member_permission_overrides o
      join public.permissions p on p.id=o.permission_id
      where o.organization_id=m.organization_id and o.member_id=m.id
        and o.effect='grant'
        and (p.code=p_permission_code or (p_permission_code in ('finance.read','finances.read') and p.code in ('finance.read','finances.read')))
    ) then true
    when m.custom_role_id is not null then exists (
      select 1
      from public.organization_custom_role_permissions crp
      join public.permissions p on p.id=crp.permission_id
      join public.organization_custom_roles cr on cr.id=crp.custom_role_id and cr.organization_id=crp.organization_id
      where crp.organization_id=m.organization_id
        and crp.custom_role_id=m.custom_role_id
        and cr.is_active=true
        and (p.code=p_permission_code or (p_permission_code in ('finance.read','finances.read') and p.code in ('finance.read','finances.read')))
    )
    when exists(select 1 from public.organization_role_permission_configs c where c.organization_id=m.organization_id and c.role_id=m.role_id) then exists(
      select 1 from public.organization_role_permissions rp join public.permissions p on p.id=rp.permission_id
      where rp.organization_id=m.organization_id and rp.role_id=m.role_id
        and (p.code=p_permission_code or (p_permission_code in ('finance.read','finances.read') and p.code in ('finance.read','finances.read')))
    )
    else exists(
      select 1 from public.role_permissions rp join public.permissions p on p.id=rp.permission_id
      where rp.role_id=m.role_id
        and (p.code=p_permission_code or (p_permission_code in ('finance.read','finances.read') and p.code in ('finance.read','finances.read')))
    )
   end
);
$function$;

comment on column public.organization_members.custom_role_id is
  'Optional organization-scoped custom grade. When set, its permissions replace the standard role baseline; individual overrides still take precedence.';
comment on column public.invitations.custom_role_id is
  'Optional organization-scoped custom grade to assign when the invitation is accepted.';
