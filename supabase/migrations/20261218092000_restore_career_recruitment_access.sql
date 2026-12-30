-- Restore Career and Recruitment as active DailyFlow modules.
-- All data remains protected by RLS and explicit permission checks.
insert into public.permissions(code,name,description)
values
 ('career.read','Consulter son parcours professionnel','Consulter son propre historique et les évaluations autorisées'),
 ('career.employer.read','Consulter les parcours partagés','Consulter les parcours explicitement partagés avec l’entreprise'),
 ('career.manage','Gérer les parcours professionnels','Ajouter des expériences vérifiées et répondre aux contestations'),
 ('recruitment.read','Consulter les recrutements','Consulter les offres internes et candidatures des établissements autorisés'),
 ('recruitment.manage','Gérer les recrutements','Créer des postes et gérer les candidatures')
on conflict (code) do update
set name=excluded.name, description=excluded.description;

insert into public.role_permissions(role_id,permission_id)
select r.id,p.id
from public.roles r
cross join public.permissions p
where (r.code in ('owner','admin','manager') and p.code in
 ('career.read','career.employer.read','career.manage','recruitment.read','recruitment.manage'))
   or (r.code='employee' and p.code='career.read')
on conflict do nothing;

-- Re-enable only the SELECT paths needed by the application.
alter table public.employee_career_history enable row level security;
alter table public.employee_career_shares enable row level security;
alter table public.employee_review_disputes enable row level security;
alter table public.recruitment_jobs enable row level security;
alter table public.recruitment_applications enable row level security;

drop policy if exists employee_career_shares_read_authorized on public.employee_career_shares;
create policy employee_career_shares_read_authorized
on public.employee_career_shares for select to authenticated
using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(target_organization_id,'career.employer.read')
     and revoked_at is null and expires_at>now())
);

drop policy if exists employee_career_history_read_authorized on public.employee_career_history;
create policy employee_career_history_read_authorized
on public.employee_career_history for select to authenticated
using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(organization_id,'career.read') and private.can_access_location(location_id))
 or exists (
   select 1 from public.employee_career_shares s
   where s.employee_user_id=employee_career_history.employee_user_id
     and s.revoked_at is null and s.expires_at>now()
     and private.has_permission(s.target_organization_id,'career.employer.read')
 )
);

drop policy if exists employee_review_disputes_read_authorized on public.employee_review_disputes;
create policy employee_review_disputes_read_authorized
on public.employee_review_disputes for select to authenticated
using (
 employee_user_id=(select auth.uid())
 or (private.has_permission(organization_id,'career.manage') and private.can_access_location(location_id))
 or exists (
   select 1 from public.employee_career_shares s
   where s.employee_user_id=employee_review_disputes.employee_user_id
     and s.revoked_at is null and s.expires_at>now()
     and private.has_permission(s.target_organization_id,'career.employer.read')
 )
);

drop policy if exists employee_reviews_shared_career_read on public.employee_reviews;
create policy employee_reviews_shared_career_read
on public.employee_reviews for select to authenticated
using (
 exists (
  select 1 from public.employees e
  join public.employee_career_shares s on s.employee_user_id=e.user_id
  where e.id=employee_reviews.employee_id
    and e.organization_id=employee_reviews.organization_id
    and s.revoked_at is null and s.expires_at>now()
    and private.has_permission(s.target_organization_id,'career.employer.read')
 )
);

drop policy if exists recruitment_jobs_read_authorized on public.recruitment_jobs;
create policy recruitment_jobs_read_authorized
on public.recruitment_jobs for select to authenticated
using (private.has_permission(organization_id,'recruitment.read') and private.can_access_location(location_id));

drop policy if exists recruitment_applications_read_authorized on public.recruitment_applications;
create policy recruitment_applications_read_authorized
on public.recruitment_applications for select to authenticated
using (private.has_permission(organization_id,'recruitment.read') and private.can_access_location(location_id));

revoke all on public.employee_career_shares,public.employee_career_history,
 public.employee_review_disputes,public.recruitment_jobs,public.recruitment_applications
from public,anon,authenticated;
grant select on public.employee_career_shares,public.employee_career_history,
 public.employee_review_disputes,public.recruitment_jobs,public.recruitment_applications
to authenticated;

-- The public wrappers and private implementation functions enforce auth, permissions and location scope.
revoke all on function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) from public,anon;
revoke all on function public.share_employee_career_profile(uuid,integer) from public,anon;
revoke all on function public.revoke_employee_career_profile(uuid) from public,anon;
revoke all on function public.submit_employee_review_dispute(uuid,text) from public,anon;
revoke all on function public.respond_employee_review_dispute(uuid,text,boolean) from public,anon;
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
grant execute on function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) to authenticated,service_role;
grant execute on function public.share_employee_career_profile(uuid,integer) to authenticated,service_role;
grant execute on function public.revoke_employee_career_profile(uuid) to authenticated,service_role;
grant execute on function public.submit_employee_review_dispute(uuid,text) to authenticated,service_role;
grant execute on function public.respond_employee_review_dispute(uuid,text,boolean) to authenticated,service_role;

revoke all on function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) from public,anon;
revoke all on function public.update_recruitment_job_status(uuid,uuid,text) from public,anon;
revoke all on function public.create_recruitment_application(uuid,uuid,text,text,text,text) from public,anon;
revoke all on function public.update_recruitment_application_stage(uuid,uuid,text,text) from public,anon;
revoke all on function private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date) from public,anon;
revoke all on function private.update_recruitment_job_status_internal(uuid,uuid,text) from public,anon;
revoke all on function private.create_recruitment_application_internal(uuid,uuid,text,text,text,text) from public,anon;
revoke all on function private.update_recruitment_application_stage_internal(uuid,uuid,text,text) from public,anon;

grant execute on function private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date) to authenticated,service_role;
grant execute on function private.update_recruitment_job_status_internal(uuid,uuid,text) to authenticated,service_role;
grant execute on function private.create_recruitment_application_internal(uuid,uuid,text,text,text,text) to authenticated,service_role;
grant execute on function private.update_recruitment_application_stage_internal(uuid,uuid,text,text) to authenticated,service_role;
grant execute on function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) to authenticated,service_role;
grant execute on function public.update_recruitment_job_status(uuid,uuid,text) to authenticated,service_role;
grant execute on function public.create_recruitment_application(uuid,uuid,text,text,text,text) to authenticated,service_role;
grant execute on function public.update_recruitment_application_stage(uuid,uuid,text,text) to authenticated,service_role;
