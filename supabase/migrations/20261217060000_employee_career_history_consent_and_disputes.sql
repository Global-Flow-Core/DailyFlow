-- Phase 4D: consent-based career history sharing and employee right of reply.
insert into public.permissions(code,name,description)
values
 ('career.read','Consulter son parcours professionnel','Consulter son propre historique et ses évaluations professionnelles'),
 ('career.employer.read','Consulter les parcours partagés','Consulter les parcours professionnels explicitement partagés avec l’entreprise'),
 ('career.manage','Gérer les parcours professionnels','Ajouter des expériences vérifiées et répondre aux contestations')
on conflict(code) do nothing;

insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code in ('owner','admin','manager') and p.code in ('career.read','career.employer.read','career.manage'))
   or (r.code='employee' and p.code='career.read')
on conflict do nothing;

create table public.employee_career_shares (
 id uuid primary key default gen_random_uuid(),
 employee_user_id uuid not null references auth.users(id) on delete cascade,
 target_organization_id uuid not null references public.organizations(id) on delete cascade,
 granted_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(employee_user_id,target_organization_id),
 constraint employee_career_share_expiry check(expires_at>granted_at)
);

create table public.employee_career_history (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 employee_id uuid not null,
 employee_user_id uuid not null references auth.users(id) on delete cascade,
 location_id uuid not null,
 job_title text not null,
 department text,
 employment_type text not null check(employment_type in ('permanent','fixed_term','temporary','intern','contractor')),
 start_date date not null,
 end_date date,
 summary text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key(employee_id,organization_id) references public.employees(id,organization_id) on delete cascade,
 foreign key(location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
 constraint employee_career_history_dates check(end_date is null or end_date>=start_date),
 constraint employee_career_history_text check(length(trim(job_title)) between 1 and 160 and
  (department is null or length(department)<=120) and (summary is null or length(summary)<=2000))
);

create table public.employee_review_disputes (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 review_id uuid not null references public.employee_reviews(id) on delete cascade,
 employee_user_id uuid not null references auth.users(id) on delete cascade,
 location_id uuid not null,
 message text not null,
 status text not null default 'open' check(status in ('open','responded','resolved')),
 response text,
 responded_by uuid references auth.users(id) on delete set null,
 responded_at timestamptz,
 resolved_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(location_id,organization_id) references public.locations(id,organization_id) on delete restrict,
 constraint employee_review_dispute_message check(length(trim(message)) between 10 and 3000),
 constraint employee_review_dispute_response check(response is null or length(trim(response)) between 1 and 3000)
);

create unique index employee_review_one_open_dispute_idx on public.employee_review_disputes(review_id)
where status in ('open','responded');
create index employee_career_history_user_idx on public.employee_career_history(employee_user_id,start_date desc);
create index employee_career_history_org_idx on public.employee_career_history(organization_id,employee_id,start_date desc);
create index employee_career_shares_target_idx on public.employee_career_shares(target_organization_id,expires_at);
create index employee_review_disputes_user_idx on public.employee_review_disputes(employee_user_id,created_at desc);

alter table public.employee_career_shares enable row level security;
alter table public.employee_career_history enable row level security;
alter table public.employee_review_disputes enable row level security;

create policy employee_career_shares_read_authorized on public.employee_career_shares
for select to authenticated using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(target_organization_id,'career.employer.read')
     and revoked_at is null and expires_at>now())
);

create policy employee_career_history_read_authorized on public.employee_career_history
for select to authenticated using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(organization_id,'career.read') and private.can_access_location(location_id))
 or exists (
   select 1 from public.employee_career_shares s
   where s.employee_user_id=employee_career_history.employee_user_id
     and s.revoked_at is null and s.expires_at>now()
     and private.has_permission(s.target_organization_id,'career.employer.read')
 )
);

create policy employee_review_disputes_read_authorized on public.employee_review_disputes
for select to authenticated using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(organization_id,'career.manage') and private.can_access_location(location_id))
 or exists (
   select 1 from public.employee_career_shares s
   where s.employee_user_id=employee_review_disputes.employee_user_id
     and s.revoked_at is null and s.expires_at>now()
     and private.has_permission(s.target_organization_id,'career.employer.read')
 )
);

create policy employee_reviews_shared_career_read on public.employee_reviews
for select to authenticated using (
 exists (
  select 1 from public.employees e
  join public.employee_career_shares s on s.employee_user_id=e.user_id
  where e.id=employee_reviews.employee_id and e.organization_id=employee_reviews.organization_id
    and s.revoked_at is null and s.expires_at>now()
    and private.has_permission(s.target_organization_id,'career.employer.read')
 )
);

revoke all on public.employee_career_shares,public.employee_career_history,public.employee_review_disputes from anon,authenticated,public;
grant select on public.employee_career_shares,public.employee_career_history,public.employee_review_disputes to authenticated;

create or replace function private.create_employee_career_history_internal(
 p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_job_title text,p_department text,
 p_employment_type text,p_start_date date,p_end_date date,p_summary text
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_user_id uuid; v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'career.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_start_date is null or (p_end_date is not null and p_end_date<p_start_date)
  or p_job_title is null or length(trim(p_job_title)) not between 1 and 160
  or (p_department is not null and length(p_department)>120)
  or (p_summary is not null and length(p_summary)>2000)
  or p_employment_type not in ('permanent','fixed_term','temporary','intern','contractor') then
  raise exception 'invalid_career_history' using errcode='22023';
 end if;
 select e.user_id into v_user_id from public.employees e
 join public.employee_locations el on el.employee_id=e.id
 where e.id=p_employee_id and e.organization_id=p_organization_id
  and el.location_id=p_location_id and private.can_access_location(p_location_id)
  and e.user_id is not null;
 if v_user_id is null then raise exception 'linked_employee_and_location_required' using errcode='22023'; end if;
 insert into public.employee_career_history(organization_id,employee_id,employee_user_id,location_id,
  job_title,department,employment_type,start_date,end_date,summary,created_by)
 values(p_organization_id,p_employee_id,v_user_id,p_location_id,trim(p_job_title),
  nullif(trim(coalesce(p_department,'')),''),p_employment_type,p_start_date,p_end_date,
  nullif(trim(coalesce(p_summary,'')),''),(select auth.uid()))
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function private.share_employee_career_profile_internal(p_target_organization_id uuid,p_expires_in_days integer default 90)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if p_expires_in_days not in (30,90,180) then raise exception 'invalid_share_duration' using errcode='22023'; end if;
 if not exists(select 1 from public.employees e where e.user_id=(select auth.uid())) then
  raise exception 'employee_profile_required' using errcode='P0002';
 end if;
 if not exists(select 1 from public.organization_members m where m.organization_id=p_target_organization_id
    and m.user_id=(select auth.uid()) and m.status='active')
   and not exists(select 1 from public.organizations o where o.id=p_target_organization_id
    and o.owner_user_id=(select auth.uid()) and o.status='active') then
  raise exception 'target_organization_membership_required' using errcode='42501';
 end if;
 insert into public.employee_career_shares(employee_user_id,target_organization_id,expires_at,revoked_at,updated_at)
 values((select auth.uid()),p_target_organization_id,now()+make_interval(days=>p_expires_in_days),null,now())
 on conflict(employee_user_id,target_organization_id) do update
 set granted_at=now(),expires_at=excluded.expires_at,revoked_at=null,updated_at=now();
end;
$function$;

create or replace function private.revoke_employee_career_profile_internal(p_target_organization_id uuid)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 update public.employee_career_shares set revoked_at=now(),updated_at=now()
 where employee_user_id=(select auth.uid()) and target_organization_id=p_target_organization_id
  and revoked_at is null;
 if not found then raise exception 'active_career_share_not_found' using errcode='P0002'; end if;
end;
$function$;

create or replace function private.submit_employee_review_dispute_internal(p_review_id uuid,p_message text)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_user_id uuid; v_org_id uuid; v_location_id uuid; v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if p_message is null or length(trim(p_message)) not between 10 and 3000 then
  raise exception 'invalid_dispute_message' using errcode='22023';
 end if;
 select e.user_id,r.organization_id,r.location_id into v_user_id,v_org_id,v_location_id
 from public.employee_reviews r join public.employees e on e.id=r.employee_id and e.organization_id=r.organization_id
 where r.id=p_review_id;
 if v_user_id is null or v_user_id<>(select auth.uid()) then raise exception 'review_not_owned' using errcode='42501'; end if;
 insert into public.employee_review_disputes(organization_id,review_id,employee_user_id,location_id,message)
 values(v_org_id,p_review_id,v_user_id,v_location_id,trim(p_message))
 returning id into v_id;
 return v_id;
end;
$function$;

create or replace function private.respond_employee_review_dispute_internal(
 p_dispute_id uuid,p_response text,p_resolve boolean default false
)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if p_response is null or length(trim(p_response)) not between 1 and 3000 then
  raise exception 'invalid_dispute_response' using errcode='22023';
 end if;
 update public.employee_review_disputes d set response=trim(p_response),status=case when p_resolve then 'resolved' else 'responded' end,
  responded_by=(select auth.uid()),responded_at=now(),resolved_at=case when p_resolve then now() else null end,updated_at=now()
 where d.id=p_dispute_id and d.status in ('open','responded')
  and private.has_permission(d.organization_id,'career.manage') and private.can_access_location(d.location_id);
 if not found then raise exception 'career_dispute_not_found_or_forbidden' using errcode='P0002'; end if;
end;
$function$;

revoke all on function private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text) from public,anon;
revoke all on function private.share_employee_career_profile_internal(uuid,integer) from public,anon;
revoke all on function private.revoke_employee_career_profile_internal(uuid) from public,anon;
revoke all on function private.submit_employee_review_dispute_internal(uuid,text) from public,anon;
revoke all on function private.respond_employee_review_dispute_internal(uuid,text,boolean) from public,anon;
grant execute on function private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text) to authenticated,service_role;
grant execute on function private.share_employee_career_profile_internal(uuid,integer) to authenticated,service_role;
grant execute on function private.revoke_employee_career_profile_internal(uuid) to authenticated,service_role;
grant execute on function private.submit_employee_review_dispute_internal(uuid,text) to authenticated,service_role;
grant execute on function private.respond_employee_review_dispute_internal(uuid,text,boolean) to authenticated,service_role;

create function public.create_employee_career_history(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_job_title text,p_department text,p_employment_type text,p_start_date date,p_end_date date,p_summary text)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_employee_career_history_internal(p_organization_id,p_employee_id,p_location_id,p_job_title,p_department,p_employment_type,p_start_date,p_end_date,p_summary); $$;
create function public.share_employee_career_profile(p_target_organization_id uuid,p_expires_in_days integer default 90)
returns void language sql security invoker set search_path=''
as $$ select private.share_employee_career_profile_internal(p_target_organization_id,p_expires_in_days); $$;
create function public.revoke_employee_career_profile(p_target_organization_id uuid)
returns void language sql security invoker set search_path=''
as $$ select private.revoke_employee_career_profile_internal(p_target_organization_id); $$;
create function public.submit_employee_review_dispute(p_review_id uuid,p_message text)
returns uuid language sql security invoker set search_path=''
as $$ select private.submit_employee_review_dispute_internal(p_review_id,p_message); $$;
create function public.respond_employee_review_dispute(p_dispute_id uuid,p_response text,p_resolve boolean default false)
returns void language sql security invoker set search_path=''
as $$ select private.respond_employee_review_dispute_internal(p_dispute_id,p_response,p_resolve); $$;

revoke all on function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) from public,anon;
revoke all on function public.share_employee_career_profile(uuid,integer) from public,anon;
revoke all on function public.revoke_employee_career_profile(uuid) from public,anon;
revoke all on function public.submit_employee_review_dispute(uuid,text) from public,anon;
revoke all on function public.respond_employee_review_dispute(uuid,text,boolean) from public,anon;
grant execute on function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) to authenticated,service_role;
grant execute on function public.share_employee_career_profile(uuid,integer) to authenticated,service_role;
grant execute on function public.revoke_employee_career_profile(uuid) to authenticated,service_role;
grant execute on function public.submit_employee_review_dispute(uuid,text) to authenticated,service_role;
grant execute on function public.respond_employee_review_dispute(uuid,text,boolean) to authenticated,service_role;
