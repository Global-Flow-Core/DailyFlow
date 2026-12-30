-- Per-member permission overrides. Role permissions remain the baseline;
-- explicit grants/denials apply only to one active organization member.
create table if not exists public.organization_member_permission_overrides (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  member_id uuid not null references public.organization_members(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  effect text not null check (effect in ('grant','deny')),
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id),
  constraint organization_member_permission_overrides_unique unique (organization_id, member_id, permission_id)
);

create index if not exists organization_member_permission_overrides_member_idx
  on public.organization_member_permission_overrides (organization_id, member_id);

alter table public.organization_member_permission_overrides enable row level security;

drop policy if exists "Owners and members can read own permission overrides" on public.organization_member_permission_overrides;
create policy "Owners and members can read own permission overrides"
on public.organization_member_permission_overrides for select to authenticated
using (
  private.is_org_owner(organization_id)
  or exists (
    select 1 from public.organization_members m
    where m.id = member_id
      and m.organization_id = organization_member_permission_overrides.organization_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  )
);

revoke all on public.organization_member_permission_overrides from anon, authenticated;
grant select on public.organization_member_permission_overrides to authenticated;

create or replace function public.save_organization_member_permission_overrides(
  p_organization_id uuid,
  p_member_id uuid,
  p_grant_permission_ids uuid[],
  p_deny_permission_ids uuid[]
) returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_member_count integer;
  v_grant_count integer;
  v_deny_count integer;
  v_grant_distinct integer;
  v_deny_distinct integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if not private.is_org_owner(p_organization_id) then
    raise exception 'Only the organization owner can customize member permissions' using errcode='42501';
  end if;
  select count(*) into v_member_count
  from public.organization_members m
  where m.id=p_member_id and m.organization_id=p_organization_id and m.status='active';
  if v_member_count <> 1 then
    raise exception 'Active organization member not found' using errcode='22023';
  end if;

  select count(*),count(distinct x)
    into v_grant_count,v_grant_distinct
  from unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) as t(x);
  select count(*),count(distinct x)
    into v_deny_count,v_deny_distinct
  from unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) as t(x);

  if v_grant_count > 250 or v_deny_count > 250
     or v_grant_count <> v_grant_distinct or v_deny_count <> v_deny_distinct then
    raise exception 'Invalid permission list' using errcode='22023';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) g(id)
    join unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) d(id) on d.id=g.id
  ) then
    raise exception 'A permission cannot be granted and denied together' using errcode='22023';
  end if;
  if exists (
    select 1 from (
      select unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) as id
      union
      select unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) as id
    ) requested
    left join public.permissions p on p.id=requested.id
    where p.id is null
  ) then
    raise exception 'Unknown permission identifier' using errcode='22023';
  end if;
  if exists (
    select 1 from public.permissions p
    where p.id=any(coalesce(p_grant_permission_ids,array[]::uuid[]) || coalesce(p_deny_permission_ids,array[]::uuid[]))
      and p.code=any(array['permissions.manage','members.manage','organization.manage','locations.manage','subscription.read','subscription.manage']::text[])
  ) then
    raise exception 'Core administration permissions cannot be overridden' using errcode='42501';
  end if;

  delete from public.organization_member_permission_overrides
  where organization_id=p_organization_id and member_id=p_member_id;

  insert into public.organization_member_permission_overrides
    (organization_id,member_id,permission_id,effect,created_by)
  select p_organization_id,p_member_id,x,'grant',auth.uid()
  from unnest(coalesce(p_grant_permission_ids,array[]::uuid[])) as t(x);

  insert into public.organization_member_permission_overrides
    (organization_id,member_id,permission_id,effect,created_by)
  select p_organization_id,p_member_id,x,'deny',auth.uid()
  from unnest(coalesce(p_deny_permission_ids,array[]::uuid[])) as t(x);
end;
$function$;

revoke all on function public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[]) from public, anon;
grant execute on function public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[]) to authenticated;
