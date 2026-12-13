-- Customer feedback portal and organization email notifications.
-- Development branch only. Apply only after review and approved Supabase migration workflow.

create table public.organization_feedback_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  notification_email text,
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_feedback_email_valid
    check (notification_email is null or notification_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);

create table public.customer_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid,
  customer_name text not null check (length(btrim(customer_name)) between 1 and 120),
  customer_email text,
  rating smallint not null check (rating between 1 and 5),
  feedback_type text not null check (feedback_type in ('review', 'suggestion', 'complaint')),
  message text not null check (length(btrim(message)) between 10 and 4000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  notification_status text not null default 'not_configured'
    check (notification_status in ('pending', 'sent', 'failed', 'not_configured')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (location_id, organization_id)
    references public.locations(id, organization_id) on delete restrict
);

create index customer_feedback_org_created_idx
  on public.customer_feedback (organization_id, created_at desc);
create index customer_feedback_org_status_idx
  on public.customer_feedback (organization_id, status, created_at desc);

alter table public.organization_feedback_settings enable row level security;
alter table public.customer_feedback enable row level security;

revoke all on public.organization_feedback_settings from public, anon, authenticated;
revoke all on public.customer_feedback from public, anon, authenticated;
grant select on public.organization_feedback_settings to authenticated;
grant select on public.customer_feedback to authenticated;
grant select on public.organization_feedback_settings to service_role;\ngrant select on public.customer_feedback to service_role;
grant update (notification_status) on public.customer_feedback to service_role;

insert into public.permissions (code, name, description)
values
  ('feedback.read', 'Consulter les avis clients', 'Consulter les avis, suggestions et réclamations reçus'),
  ('feedback.manage', 'Gérer les avis clients', 'Configurer les notifications et traiter les avis clients')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code in ('owner', 'admin', 'manager', 'viewer')
  and p.code = 'feedback.read'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code in ('owner', 'admin')
  and p.code = 'feedback.manage'
on conflict do nothing;

create policy organization_feedback_settings_read
  on public.organization_feedback_settings
  for select to authenticated
  using (private.has_permission(organization_id, 'feedback.manage'));

create policy customer_feedback_read
  on public.customer_feedback
  for select to authenticated
  using (
    private.has_permission(organization_id, 'feedback.read')
    or private.has_permission(organization_id, 'feedback.manage')
  );

create or replace function public.get_public_feedback_form(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_name text;
  v_enabled boolean;
  v_locations jsonb;
begin
  select o.name into v_name
  from public.organizations o
  where o.id = p_organization_id;

  if v_name is null then
    return null;
  end if;

  select coalesce(s.notifications_enabled, true)
    into v_enabled
  from (select 1) seed
  left join public.organization_feedback_settings s
    on s.organization_id = p_organization_id;

  if not coalesce(v_enabled, true) then
    return null;
  end if;

  select coalesce(
    jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) order by l.name),
    '[]'::jsonb
  )
  into v_locations
  from public.locations l
  where l.organization_id = p_organization_id
    and l.is_active = true;

  return jsonb_build_object(
    'organization_name', v_name,
    'locations', v_locations
  );
end;
$$;

create or replace function public.submit_customer_feedback(
  p_organization_id uuid,
  p_location_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_rating integer,
  p_feedback_type text,
  p_message text,
  p_website text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_feedback_id uuid;
  v_enabled boolean;
begin
  if coalesce(p_website, '') <> '' then
    raise exception 'Invalid submission' using errcode = '22023';
  end if;

  if p_organization_id is null
    or p_rating is null
    or p_feedback_type is null
    or length(btrim(coalesce(p_customer_name, ''))) not between 1 and 120
    or length(btrim(coalesce(p_message, ''))) not between 10 and 4000
    or p_rating not between 1 and 5
    or p_feedback_type not in ('review', 'suggestion', 'complaint')
    or (nullif(btrim(coalesce(p_customer_email, '')), '') is not null
        and btrim(p_customer_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'Invalid feedback fields' using errcode = '22023';
  end if;

  select coalesce(s.notifications_enabled, true)
    into v_enabled
  from (select 1) seed
  left join public.organization_feedback_settings s
    on s.organization_id = p_organization_id;

  if not coalesce(v_enabled, true) then
    raise exception 'Feedback is disabled' using errcode = '55000';
  end if;

  if not exists (select 1 from public.organizations o where o.id = p_organization_id) then
    raise exception 'Organization not found' using errcode = 'P0002';
  end if;

  if p_location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = p_location_id
      and l.organization_id = p_organization_id
      and l.is_active = true
  ) then
    raise exception 'Invalid location' using errcode = '22023';
  end if;

  insert into public.customer_feedback (
    organization_id, location_id, customer_name, customer_email,
    rating, feedback_type, message
  ) values (
    p_organization_id, p_location_id, btrim(p_customer_name),
    nullif(btrim(coalesce(p_customer_email, '')), ''),
    p_rating, p_feedback_type, btrim(p_message)
  )
  returning id into v_feedback_id;

  return v_feedback_id;
end;
$$;

create or replace function public.save_organization_feedback_settings(
  p_organization_id uuid,
  p_notification_email text,
  p_notifications_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if auth.uid() is null
    or not private.has_permission(p_organization_id, 'feedback.manage') then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if p_notification_email is not null
    and btrim(p_notification_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Invalid notification email' using errcode = '22023';
  end if;

  insert into public.organization_feedback_settings (
    organization_id, notification_email, notifications_enabled
  ) values (
    p_organization_id, nullif(btrim(p_notification_email), ''), coalesce(p_notifications_enabled, true)
  )
  on conflict (organization_id) do update
    set notification_email = excluded.notification_email,
        notifications_enabled = excluded.notifications_enabled,
        updated_at = now();
end;
$$;

create or replace function public.update_customer_feedback_status(
  p_feedback_id uuid,
  p_organization_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if auth.uid() is null
    or not private.has_permission(p_organization_id, 'feedback.manage') then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if p_status not in ('new', 'in_progress', 'resolved') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;

  update public.customer_feedback
    set status = p_status, updated_at = now()
  where id = p_feedback_id and organization_id = p_organization_id;

  if not found then
    raise exception 'Feedback not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.get_public_feedback_form(uuid) from public;
revoke all on function public.submit_customer_feedback(uuid, uuid, text, text, integer, text, text, text) from public;
revoke all on function public.save_organization_feedback_settings(uuid, text, boolean) from public;
revoke all on function public.update_customer_feedback_status(uuid, uuid, text) from public;

grant execute on function public.get_public_feedback_form(uuid) to anon, authenticated;
grant execute on function public.submit_customer_feedback(uuid, uuid, text, text, integer, text, text, text) to anon, authenticated;
grant execute on function public.save_organization_feedback_settings(uuid, text, boolean) to authenticated;
grant execute on function public.update_customer_feedback_status(uuid, uuid, text) to authenticated;
