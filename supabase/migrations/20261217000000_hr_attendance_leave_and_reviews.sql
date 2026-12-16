-- Phase 4B: employee self-service, attendance, leave requests and performance reviews.
alter table public.employees
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create unique index if not exists employees_org_user_unique
  on public.employees(organization_id,user_id) where user_id is not null;

insert into public.permissions(code,name,description)
values
  ('attendance.read','Consulter les présences','Voir les présences des établissements autorisés'),
  ('attendance.manage','Gérer les présences','Enregistrer et corriger les présences'),
  ('leaves.read','Consulter les congés','Voir les demandes de congés des établissements autorisés'),
  ('leaves.manage','Gérer les congés','Valider ou refuser les demandes de congés'),
  ('reviews.read','Consulter les évaluations','Voir les évaluations professionnelles autorisées'),
  ('reviews.manage','Gérer les évaluations','Créer les évaluations professionnelles')
on conflict (code) do nothing;

insert into public.role_permissions(role_id,permission_id)
select r.id,p.id
from public.roles r cross join public.permissions p
where (r.code in ('owner','admin') and p.code in
  ('attendance.read','attendance.manage','leaves.read','leaves.manage','reviews.read','reviews.manage'))
   or (r.code='manager' and p.code in
  ('attendance.read','attendance.manage','leaves.read','leaves.manage','reviews.read','reviews.manage'))
on conflict do nothing;

create table public.employee_attendance (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null,
  location_id uuid not null,
  work_date date not null,
  check_in_at timestamptz,
  check_out_at timestamptz,
  status text not null default 'present' check (status in ('present','late','remote','absent','corrected')),
  note text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (employee_id,organization_id) references public.employees(id,organization_id) on delete cascade,
  foreign key (location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
  unique(employee_id,location_id,work_date),
  constraint employee_attendance_chronology check (check_out_at is null or (check_in_at is not null and check_out_at > check_in_at)),
  constraint employee_attendance_note_length check (note is null or length(note) <= 500)
);

create table public.employee_leave_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null,
  location_id uuid not null,
  leave_type text not null check (leave_type in ('annual','sick','unpaid','parental','exceptional','other')),
  start_date date not null,
  end_date date not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (employee_id,organization_id) references public.employees(id,organization_id) on delete cascade,
  foreign key (location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
  constraint employee_leave_dates check (end_date >= start_date and end_date - start_date <= 365),
  constraint employee_leave_reason_length check (reason is null or length(reason) <= 1000),
  constraint employee_leave_review_note_length check (review_note is null or length(review_note) <= 1000)
);

create table public.employee_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null,
  location_id uuid not null,
  period_start date not null,
  period_end date not null,
  overall_rating smallint not null check (overall_rating between 1 and 5),
  strengths text not null,
  improvement_areas text not null,
  manager_comments text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (employee_id,organization_id) references public.employees(id,organization_id) on delete cascade,
  foreign key (location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
  constraint employee_review_period check (period_end >= period_start and period_end - period_start <= 366),
  constraint employee_review_text_lengths check (
    length(trim(strengths)) between 1 and 3000 and
    length(trim(improvement_areas)) between 1 and 3000 and
    (manager_comments is null or length(manager_comments) <= 3000)
  )
);

create index employee_attendance_org_date_idx on public.employee_attendance(organization_id,work_date desc,location_id);
create index employee_leave_org_status_idx on public.employee_leave_requests(organization_id,status,start_date);
create index employee_reviews_employee_period_idx on public.employee_reviews(employee_id,period_end desc);

alter table public.employee_attendance enable row level security;
alter table public.employee_leave_requests enable row level security;
alter table public.employee_reviews enable row level security;

create policy employee_attendance_read_authorized on public.employee_attendance
for select to authenticated using (
  exists (select 1 from public.employees e where e.id=employee_attendance.employee_id
    and e.organization_id=employee_attendance.organization_id and e.user_id=(select auth.uid()))
  or (private.has_permission(organization_id,'attendance.read') and private.can_access_location(location_id))
);
create policy employee_leave_read_authorized on public.employee_leave_requests
for select to authenticated using (
  exists (select 1 from public.employees e where e.id=employee_leave_requests.employee_id
    and e.organization_id=employee_leave_requests.organization_id and e.user_id=(select auth.uid()))
  or (private.has_permission(organization_id,'leaves.read') and private.can_access_location(location_id))
);
create policy employee_reviews_read_authorized on public.employee_reviews
for select to authenticated using (
  exists (select 1 from public.employees e where e.id=employee_reviews.employee_id
    and e.organization_id=employee_reviews.organization_id and e.user_id=(select auth.uid()))
  or (private.has_permission(organization_id,'reviews.read') and private.can_access_location(location_id))
);

revoke all on public.employee_attendance,public.employee_leave_requests,public.employee_reviews from anon,authenticated,public;
grant select on public.employee_attendance,public.employee_leave_requests,public.employee_reviews to authenticated;

create or replace function public.link_employee_account(p_organization_id uuid,p_employee_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path=''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'hr.manage') then raise exception 'forbidden' using errcode='42501'; end if;
  if not exists(select 1 from public.employees e where e.id=p_employee_id and e.organization_id=p_organization_id and e.status <> 'terminated') then
    raise exception 'employee_not_found' using errcode='P0002';
  end if;
  if not exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.user_id=p_user_id and m.status='active') then
    raise exception 'active_member_required' using errcode='22023';
  end if;
  update public.employees set user_id=p_user_id,updated_at=now()
  where id=p_employee_id and organization_id=p_organization_id;
end;
$function$;

create or replace function public.record_employee_attendance(
  p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_action text
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_date date; v_id uuid; v_timezone text;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if p_action not in ('check_in','check_out') then raise exception 'invalid_attendance_action' using errcode='22023'; end if;
  if not exists(select 1 from public.employees e join public.employee_locations el on el.employee_id=e.id
    where e.id=p_employee_id and e.organization_id=p_organization_id and el.location_id=p_location_id
      and e.status='active' and (e.user_id=(select auth.uid()) or private.has_permission(p_organization_id,'attendance.manage'))
      and private.can_access_location(p_location_id)) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  select coalesce(nullif(l.timezone,''),o.timezone,'Africa/Abidjan') into v_timezone
  from public.locations l join public.organizations o on o.id=l.organization_id
  where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active=true;
  if v_timezone is null or not exists(select 1 from pg_timezone_names where name=v_timezone) then v_timezone:='Africa/Abidjan'; end if;
  v_date:=timezone(v_timezone,now())::date;
  if p_action='check_in' then
    insert into public.employee_attendance(organization_id,employee_id,location_id,work_date,check_in_at,created_by,updated_by)
    values(p_organization_id,p_employee_id,p_location_id,v_date,now(),(select auth.uid()),(select auth.uid()))
    on conflict(employee_id,location_id,work_date) do update
      set check_in_at=coalesce(public.employee_attendance.check_in_at,excluded.check_in_at),
          updated_at=now(),updated_by=(select auth.uid())
    where public.employee_attendance.check_in_at is null
    returning id into v_id;
    if v_id is null then raise exception 'attendance_already_started' using errcode='23505'; end if;
  else
    update public.employee_attendance set check_out_at=now(),updated_at=now(),updated_by=(select auth.uid())
    where organization_id=p_organization_id and employee_id=p_employee_id and location_id=p_location_id
      and work_date=v_date and check_in_at is not null and check_out_at is null
    returning id into v_id;
    if v_id is null then raise exception 'attendance_check_in_required_or_already_closed' using errcode='22023'; end if;
  end if;
  return v_id;
end;
$function$;

create or replace function public.create_employee_leave_request(
  p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_leave_type text,
  p_start_date date,p_end_date date,p_reason text default null
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if p_leave_type not in ('annual','sick','unpaid','parental','exceptional','other')
     or p_start_date is null or p_end_date is null or p_end_date<p_start_date
     or p_end_date-p_start_date>365 or (p_reason is not null and length(p_reason)>1000) then
    raise exception 'invalid_leave_request' using errcode='22023';
  end if;
  if not exists(select 1 from public.employees e join public.employee_locations el on el.employee_id=e.id
    where e.id=p_employee_id and e.organization_id=p_organization_id and el.location_id=p_location_id
      and e.status='active' and (e.user_id=(select auth.uid()) or private.has_permission(p_organization_id,'hr.manage'))
      and private.can_access_location(p_location_id)) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_employee_id::text,0));
  if exists(select 1 from public.employee_leave_requests r
    where r.employee_id=p_employee_id and r.status in ('pending','approved')
      and daterange(r.start_date,r.end_date,'[]') && daterange(p_start_date,p_end_date,'[]')) then
    raise exception 'leave_request_overlap' using errcode='23P01';
  end if;
  insert into public.employee_leave_requests(organization_id,employee_id,location_id,leave_type,start_date,end_date,reason)
  values(p_organization_id,p_employee_id,p_location_id,p_leave_type,p_start_date,p_end_date,nullif(trim(coalesce(p_reason,'')),''))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.review_employee_leave_request(
  p_organization_id uuid,p_request_id uuid,p_decision text,p_review_note text default null
)
returns void language plpgsql security definer set search_path=''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'leaves.manage') then raise exception 'forbidden' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') or (p_review_note is not null and length(p_review_note)>1000) then
    raise exception 'invalid_leave_decision' using errcode='22023';
  end if;
  update public.employee_leave_requests r set status=p_decision,reviewed_by=(select auth.uid()),
    reviewed_at=now(),review_note=nullif(trim(coalesce(p_review_note,'')),''),updated_at=now()
  where r.id=p_request_id and r.organization_id=p_organization_id and r.status='pending'
    and private.can_access_location(r.location_id);
  if not found then raise exception 'pending_leave_request_not_found' using errcode='P0002'; end if;
end;
$function$;

create or replace function public.create_employee_review(
  p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_period_start date,p_period_end date,
  p_overall_rating integer,p_strengths text,p_improvement_areas text,p_manager_comments text default null
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'reviews.manage') then raise exception 'forbidden' using errcode='42501'; end if;
  if p_period_start is null or p_period_end is null or p_period_end<p_period_start or p_period_end-p_period_start>366
     or p_overall_rating not between 1 and 5 or length(trim(coalesce(p_strengths,''))) not between 1 and 3000
     or length(trim(coalesce(p_improvement_areas,''))) not between 1 and 3000
     or (p_manager_comments is not null and length(p_manager_comments)>3000) then
    raise exception 'invalid_employee_review' using errcode='22023';
  end if;
  if not exists(select 1 from public.employees e join public.employee_locations el on el.employee_id=e.id
    where e.id=p_employee_id and e.organization_id=p_organization_id and e.status <> 'terminated'
      and el.location_id=p_location_id and private.can_access_location(p_location_id)) then
    raise exception 'employee_location_not_accessible' using errcode='42501';
  end if;
  insert into public.employee_reviews(organization_id,employee_id,location_id,period_start,period_end,
    overall_rating,strengths,improvement_areas,manager_comments,created_by)
  values(p_organization_id,p_employee_id,p_location_id,p_period_start,p_period_end,p_overall_rating,
    trim(p_strengths),trim(p_improvement_areas),nullif(trim(coalesce(p_manager_comments,'')),''),(select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$function$;

revoke all on function public.link_employee_account(uuid,uuid,uuid) from public,anon;
revoke all on function public.record_employee_attendance(uuid,uuid,uuid,text) from public,anon;
revoke all on function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) from public,anon;
revoke all on function public.review_employee_leave_request(uuid,uuid,text,text) from public,anon;
revoke all on function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) from public,anon;
grant execute on function public.link_employee_account(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function public.record_employee_attendance(uuid,uuid,uuid,text) to authenticated,service_role;
grant execute on function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) to authenticated,service_role;
grant execute on function public.review_employee_leave_request(uuid,uuid,text,text) to authenticated,service_role;
grant execute on function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) to authenticated,service_role;

comment on table public.employee_attendance is 'Daily employee attendance records; self-service is restricted to the linked employee account.';
comment on table public.employee_leave_requests is 'Employee leave requests with manager approval and overlap prevention.';
comment on table public.employee_reviews is 'Private performance reviews visible only to authorized HR roles and the reviewed employee.';
