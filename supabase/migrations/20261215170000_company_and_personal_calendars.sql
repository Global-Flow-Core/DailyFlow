-- DailyFlow company and personal calendars with private, role-aware access.
begin;

insert into public.permissions (code, name, description)
values
  ('calendar.read','Consulter les calendriers','Consulter les événements de l’entreprise et son agenda individuel'),
  ('calendar.manage','Gérer le calendrier de l’entreprise','Créer et gérer les événements collectifs et les événements attribués')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where
  (r.code = 'admin' and p.code in ('calendar.read','calendar.manage'))
  or (r.code in ('manager','employee','viewer') and p.code = 'calendar.read')
on conflict do nothing;

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  assigned_user_id uuid references auth.users(id) on delete set null,
  title text not null check (length(btrim(title)) between 2 and 160),
  description text check (description is null or length(description) <= 2000),
  event_type text not null default 'other'
    check (event_type in ('meeting','appointment','task','deadline','training','conference','workday','other')),
  visibility text not null default 'personal'
    check (visibility in ('company','assigned','personal')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reminder_minutes integer not null default 15
    check (reminder_minutes in (0,10,15,30,60,1440)),
  status text not null default 'scheduled'
    check (status in ('scheduled','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_event_time_check check (ends_at > starts_at),
  constraint calendar_event_assignment_check check (
    (visibility = 'assigned' and assigned_user_id is not null)
    or (visibility in ('company','personal') and assigned_user_id is null)
  ),
  constraint calendar_event_location_org_fk
    foreign key (location_id, organization_id)
    references public.locations(id, organization_id) on delete set null
);

create index calendar_events_org_start_idx
  on public.calendar_events(organization_id, starts_at)
  where status = 'scheduled';
create index calendar_events_assigned_start_idx
  on public.calendar_events(assigned_user_id, starts_at)
  where status = 'scheduled';

alter table public.calendar_events enable row level security;
revoke all on public.calendar_events from public, anon;
grant select, insert, update, delete on public.calendar_events to authenticated;

create policy calendar_events_read
on public.calendar_events for select to authenticated
using (
  (location_id is null or private.can_access_location(location_id))
  and (
    (visibility = 'company' and private.has_permission(organization_id,'calendar.read'))
    or (visibility = 'assigned' and (
      created_by = (select auth.uid())
      or assigned_user_id = (select auth.uid())
      or private.has_permission(organization_id,'calendar.manage')
    ))
    or (visibility = 'personal' and created_by = (select auth.uid()))
  )
);

create policy calendar_events_insert
on public.calendar_events for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (location_id is null or private.can_access_location(location_id))
  and (
    (visibility = 'personal' and assigned_user_id is null
      and private.has_permission(organization_id,'calendar.read'))
    or (visibility in ('company','assigned')
      and private.has_permission(organization_id,'calendar.manage'))
  )
  and (
    assigned_user_id is null
    or exists (
      select 1 from public.organization_members m
      where m.organization_id = calendar_events.organization_id
        and m.user_id = calendar_events.assigned_user_id
        and m.status = 'active'
    )
  )
);

create policy calendar_events_update
on public.calendar_events for update to authenticated
using (
  private.has_permission(organization_id,'calendar.manage')
  or (created_by = (select auth.uid()) and visibility = 'personal')
)
with check (
  private.has_permission(organization_id,'calendar.manage')
  or (created_by = (select auth.uid()) and visibility = 'personal'
      and assigned_user_id is null)
);

create policy calendar_events_delete
on public.calendar_events for delete to authenticated
using (
  private.has_permission(organization_id,'calendar.manage')
  or (created_by = (select auth.uid()) and visibility = 'personal')
);

create table public.calendar_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  event_id uuid not null references public.calendar_events(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (event_id, recipient_id)
);

create index calendar_notifications_recipient_idx
  on public.calendar_notifications(recipient_id, created_at desc)
  where read_at is null;

alter table public.calendar_notifications enable row level security;
revoke all on public.calendar_notifications from public, anon;
grant select, update on public.calendar_notifications to authenticated;

create policy calendar_notifications_recipient_read
on public.calendar_notifications for select to authenticated
using (recipient_id = (select auth.uid()));

create policy calendar_notifications_recipient_mark_read
on public.calendar_notifications for update to authenticated
using (recipient_id = (select auth.uid()))
with check (recipient_id = (select auth.uid()));

create or replace function public.process_calendar_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_inserted integer := 0;
begin
  with due_recipients as (
    select e.id as event_id, e.organization_id, e.title, e.starts_at, e.assigned_user_id as recipient_id
    from public.calendar_events e
    where e.status = 'scheduled'
      and e.visibility = 'assigned'
      and e.assigned_user_id is not null
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
    union
    select e.id, e.organization_id, e.title, e.starts_at, e.created_by
    from public.calendar_events e
    where e.status = 'scheduled'
      and e.visibility = 'personal'
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
    union
    select e.id, e.organization_id, e.title, e.starts_at, m.user_id
    from public.calendar_events e
    join public.organization_members m
      on m.organization_id = e.organization_id and m.status = 'active'
    where e.status = 'scheduled'
      and e.visibility = 'company'
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
    union
    select e.id, e.organization_id, e.title, e.starts_at, o.owner_user_id
    from public.calendar_events e
    join public.organizations o on o.id = e.organization_id
    where e.status = 'scheduled'
      and e.visibility = 'company'
      and e.reminder_minutes > 0
      and e.starts_at > now()
      and e.starts_at <= now() + make_interval(mins => e.reminder_minutes)
  )
  insert into public.calendar_notifications(
    organization_id, event_id, recipient_id, title, starts_at
  )
  select d.organization_id, d.event_id, d.recipient_id, d.title, d.starts_at
  from due_recipients d
  where not exists (
    select 1 from public.calendar_notifications n
    where n.event_id = d.event_id and n.recipient_id = d.recipient_id
  )
  on conflict (event_id, recipient_id) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$function$;

revoke all on function public.process_calendar_reminders() from public, anon, authenticated;
grant execute on function public.process_calendar_reminders() to service_role;

commit;
