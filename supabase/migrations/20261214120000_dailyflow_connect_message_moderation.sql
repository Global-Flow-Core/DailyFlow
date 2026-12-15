-- DailyFlow Connect: member message reporting and employer moderation queue.
-- No direct table writes are exposed; all state changes use authorization-checked RPCs.
begin;

create table public.communication_message_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  message_id uuid not null,
  reported_message_body text not null,
  reporter_id uuid not null references auth.users(id),
  reason text not null check (reason in ('inappropriate','harassment','spam','confidential_data','other')),
  details text check (details is null or length(details) <= 1000),
  status text not null default 'open' check (status in ('open','reviewed','dismissed','message_removed')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id),
  foreign key (message_id, organization_id)
    references public.communication_messages(id, organization_id) on delete cascade
);

create index communication_message_reports_queue_idx
  on public.communication_message_reports(organization_id, status, created_at desc);

alter table public.communication_message_reports enable row level security;
revoke all on public.communication_message_reports from public, anon, authenticated;
grant select on public.communication_message_reports to authenticated;

create policy communication_message_reports_moderator_read
on public.communication_message_reports
for select to authenticated
using (private.has_permission(organization_id, 'members.manage'));

create or replace function public.report_communication_message(
  p_organization_id uuid,
  p_message_id uuid,
  p_reason text,
  p_details text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_report_id uuid;
  v_sender_id uuid;
  v_space_id uuid;
  v_message_body text;
begin
  if (select auth.uid()) is null then
    raise exception 'unauthorized' using errcode='42501';
  end if;
  if p_reason not in ('inappropriate','harassment','spam','confidential_data','other')
     or length(coalesce(p_details,'')) > 1000 then
    raise exception 'invalid_report' using errcode='22023';
  end if;

  select m.sender_id,m.space_id,m.body into v_sender_id,v_space_id,v_message_body
  from public.communication_messages m
  where m.id=p_message_id and m.organization_id=p_organization_id
    and m.deleted_at is null;

  if v_space_id is null
     or v_sender_id=(select auth.uid())
     or not private.is_communication_space_member(v_space_id,(select auth.uid())) then
    raise exception 'message_not_reportable' using errcode='42501';
  end if;

  insert into public.communication_message_reports(
    organization_id,message_id,reported_message_body,reporter_id,reason,details
  ) values (
    p_organization_id,p_message_id,v_message_body,(select auth.uid()),p_reason,
    nullif(btrim(coalesce(p_details,'')),'')
  )
  on conflict (message_id,reporter_id) do nothing
  returning id into v_report_id;

  if v_report_id is null then
    select id into v_report_id from public.communication_message_reports
    where message_id=p_message_id and reporter_id=(select auth.uid());
  end if;
  return v_report_id;
end;
$function$;

create or replace function public.moderate_communication_message_report(
  p_organization_id uuid,
  p_report_id uuid,
  p_decision text
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_message_id uuid;
  v_space_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_permission(p_organization_id,'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_decision not in ('reviewed','dismissed','message_removed') then
    raise exception 'invalid_decision' using errcode='22023';
  end if;

  select r.message_id into v_message_id
  from public.communication_message_reports r
  where r.id=p_report_id and r.organization_id=p_organization_id
    and r.status='open'
  for update;

  if v_message_id is null then
    raise exception 'report_not_found_or_closed' using errcode='P0002';
  end if;

  select m.space_id into v_space_id
  from public.communication_messages m
  where m.id=v_message_id and m.organization_id=p_organization_id
  for update;

  if p_decision='message_removed' then
    update public.communication_messages
    set deleted_at=now()
    where id=v_message_id and organization_id=p_organization_id
      and deleted_at is null;
  end if;

  update public.communication_message_reports
  set status=p_decision,reviewed_by=(select auth.uid()),reviewed_at=now()
  where id=p_report_id and organization_id=p_organization_id;
end;
$function$;

revoke all on function public.report_communication_message(uuid,uuid,text,text) from public,anon;
revoke all on function public.moderate_communication_message_report(uuid,uuid,text) from public,anon;
grant execute on function public.report_communication_message(uuid,uuid,text,text) to authenticated;
grant execute on function public.moderate_communication_message_report(uuid,uuid,text) to authenticated;

commit;
