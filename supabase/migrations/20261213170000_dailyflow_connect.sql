-- DailyFlow Connect: private organization communication spaces, messages and polls.
-- Development branch only. Validate on an isolated Supabase project before applying anywhere.
begin;

create table public.communication_spaces (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid,
  space_type text not null check (space_type in ('announcement','group')),
  title text not null check (length(btrim(title)) between 2 and 120),
  description text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, organization_id),
  foreign key (location_id, organization_id)
    references public.locations(id, organization_id) on delete cascade
);

create table public.communication_space_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  space_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (space_id, user_id),
  foreign key (space_id, organization_id)
    references public.communication_spaces(id, organization_id) on delete cascade
);

create table public.communication_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  space_id uuid not null,
  sender_id uuid not null references auth.users(id),
  body text not null check (length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  unique (id, organization_id),
  foreign key (space_id, organization_id)
    references public.communication_spaces(id, organization_id) on delete cascade
);

create table public.communication_message_receipts (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  message_id uuid not null,
  user_id uuid not null references auth.users(id),
  read_at timestamptz not null default now(),
  primary key (message_id, user_id),
  foreign key (message_id, organization_id)
    references public.communication_messages(id, organization_id) on delete cascade
);

create table public.communication_polls (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  space_id uuid not null,
  created_by uuid not null references auth.users(id),
  question text not null check (length(btrim(question)) between 5 and 500),
  closes_at timestamptz,
  results_visibility text not null default 'after_vote'
    check (results_visibility in ('after_vote','after_close')),
  allow_vote_change boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  foreign key (space_id, organization_id)
    references public.communication_spaces(id, organization_id) on delete cascade
);

create table public.communication_poll_options (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  poll_id uuid not null,
  label text not null check (length(btrim(label)) between 1 and 160),
  sort_order smallint not null default 0,
  unique (id, poll_id),
  foreign key (poll_id, organization_id)
    references public.communication_polls(id, organization_id) on delete cascade
);

create table public.communication_poll_votes (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  poll_id uuid not null,
  option_id uuid not null,
  user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id),
  foreign key (poll_id, organization_id)
    references public.communication_polls(id, organization_id) on delete cascade,
  foreign key (option_id, poll_id)
    references public.communication_poll_options(id, poll_id) on delete cascade
);

create index communication_spaces_org_idx
  on public.communication_spaces(organization_id, created_at desc);
create index communication_space_members_user_idx
  on public.communication_space_members(user_id, organization_id)
  where left_at is null;
create index communication_messages_space_idx
  on public.communication_messages(space_id, created_at desc)
  where deleted_at is null;
create index communication_polls_space_idx
  on public.communication_polls(space_id, created_at desc);

alter table public.communication_spaces enable row level security;
alter table public.communication_space_members enable row level security;
alter table public.communication_messages enable row level security;
alter table public.communication_message_receipts enable row level security;
alter table public.communication_polls enable row level security;
alter table public.communication_poll_options enable row level security;
alter table public.communication_poll_votes enable row level security;

revoke all on public.communication_spaces, public.communication_space_members,
  public.communication_messages, public.communication_message_receipts,
  public.communication_polls, public.communication_poll_options,
  public.communication_poll_votes from public, anon, authenticated;

grant select on public.communication_spaces, public.communication_space_members,
  public.communication_messages, public.communication_message_receipts,
  public.communication_polls, public.communication_poll_options,
  public.communication_poll_votes to authenticated;
grant insert on public.communication_messages,
  public.communication_message_receipts,
  public.communication_poll_votes to authenticated;

create policy communication_spaces_member_read on public.communication_spaces
for select to authenticated using (
  exists (
    select 1 from public.communication_space_members sm
    where sm.space_id=id and sm.organization_id=communication_spaces.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_space_members_self_read on public.communication_space_members
for select to authenticated using (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.communication_space_members mine
    where mine.space_id=communication_space_members.space_id
      and mine.user_id=(select auth.uid()) and mine.left_at is null
  )
);

create policy communication_messages_member_read on public.communication_messages
for select to authenticated using (
  exists (
    select 1 from public.communication_space_members sm
    where sm.space_id=communication_messages.space_id
      and sm.organization_id=communication_messages.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_messages_member_send on public.communication_messages
for insert to authenticated with check (
  sender_id=(select auth.uid())
  and exists (
    select 1 from public.communication_space_members sm
    where sm.space_id=communication_messages.space_id
      and sm.organization_id=communication_messages.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_receipts_member_read on public.communication_message_receipts
for select to authenticated using (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.communication_space_members sm
    join public.communication_messages m on m.id=communication_message_receipts.message_id
      and m.organization_id=communication_message_receipts.organization_id
    where sm.space_id=m.space_id and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_receipts_self_insert on public.communication_message_receipts
for insert to authenticated with check (
  user_id=(select auth.uid())
  and exists (
    select 1 from public.communication_messages m
    join public.communication_space_members sm on sm.space_id=m.space_id
    where m.id=communication_message_receipts.message_id
      and m.organization_id=communication_message_receipts.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_polls_member_read on public.communication_polls
for select to authenticated using (
  exists (
    select 1 from public.communication_space_members sm
    where sm.space_id=communication_polls.space_id
      and sm.organization_id=communication_polls.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_poll_options_member_read on public.communication_poll_options
for select to authenticated using (
  exists (
    select 1 from public.communication_polls p
    join public.communication_space_members sm on sm.space_id=p.space_id
    where p.id=communication_poll_options.poll_id
      and p.organization_id=communication_poll_options.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_poll_votes_member_read on public.communication_poll_votes
for select to authenticated using (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.communication_polls p
    join public.communication_space_members sm on sm.space_id=p.space_id
    where p.id=communication_poll_votes.poll_id
      and p.organization_id=communication_poll_votes.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
  )
);

create policy communication_poll_votes_member_insert on public.communication_poll_votes
for insert to authenticated with check (
  user_id=(select auth.uid())
  and exists (
    select 1 from public.communication_polls p
    join public.communication_space_members sm on sm.space_id=p.space_id
    where p.id=communication_poll_votes.poll_id
      and p.organization_id=communication_poll_votes.organization_id
      and sm.user_id=(select auth.uid()) and sm.left_at is null
      and (p.closes_at is null or p.closes_at > now())
  )
);

-- Space creation is delegated only to members who already have members.manage.
-- The RPC adds only active members of the same organization and, for a site space,
-- only members assigned to that site. No client can grant itself access.
create or replace function public.create_communication_space(
  p_organization_id uuid,
  p_location_id uuid,
  p_space_type text,
  p_title text,
  p_description text,
  p_member_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare
  v_space_id uuid;
  v_owner_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_permission(p_organization_id, 'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_space_type not in ('announcement','group')
     or length(btrim(coalesce(p_title,''))) not between 2 and 120
     or coalesce(cardinality(p_member_ids),0) not between 1 and 100 then
    raise exception 'invalid_communication_space' using errcode='22023';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.locations l
    where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active
      and private.can_access_location(l.id)
  ) then
    raise exception 'invalid_location' using errcode='42501';
  end if;

  insert into public.communication_spaces(
    organization_id,location_id,space_type,title,description,created_by
  ) values (
    p_organization_id,p_location_id,p_space_type,btrim(p_title),
    nullif(btrim(coalesce(p_description,'')),''),(select auth.uid())
  ) returning id into v_space_id;

  select owner_user_id into v_owner_id
  from public.organizations where id=p_organization_id;

  insert into public.communication_space_members(organization_id,space_id,user_id)
  values (p_organization_id,v_space_id,(select auth.uid()))
  on conflict do nothing;

  if v_owner_id is not null then
    insert into public.communication_space_members(organization_id,space_id,user_id)
    values (p_organization_id,v_space_id,v_owner_id)
    on conflict do nothing;
  end if;

  if exists (
    select 1 from unnest(p_member_ids) requested(user_id)
    where not exists (
      select 1 from public.organization_members om
      where om.organization_id=p_organization_id
        and om.user_id=requested.user_id and om.status='active'
    )
    and requested.user_id is distinct from v_owner_id
  ) then
    raise exception 'invalid_space_members' using errcode='42501';
  end if;

  if p_location_id is not null and exists (
    select 1 from unnest(p_member_ids) requested(user_id)
    join public.organization_members om
      on om.organization_id=p_organization_id and om.user_id=requested.user_id and om.status='active'
    where not exists (
      select 1 from public.member_locations ml
      where ml.organization_id=p_organization_id
        and ml.member_id=om.id and ml.location_id=p_location_id
    )
  ) then
    raise exception 'member_not_assigned_to_location' using errcode='42501';
  end if;

  insert into public.communication_space_members(organization_id,space_id,user_id)
  select p_organization_id,v_space_id,requested.user_id
  from (select distinct unnest(p_member_ids) as user_id) requested
  on conflict do nothing;

  return v_space_id;
end;
$function$;

revoke all on function public.create_communication_space(uuid,uuid,text,text,text,uuid[]) from public,anon;
grant execute on function public.create_communication_space(uuid,uuid,text,text,text,uuid[]) to authenticated;

commit;
