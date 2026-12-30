-- Defer all employee career-profile and recruitment-pipeline features until DailyFlow Talent.
-- Keep existing records for a future Talent release, but remove application access now.
revoke all on public.employee_career_history, public.employee_career_shares,
  public.employee_review_disputes, public.recruitment_jobs, public.recruitment_applications
from public, anon, authenticated;

drop policy if exists employee_career_history_read_authorized on public.employee_career_history;
drop policy if exists employee_career_shares_read_authorized on public.employee_career_shares;
drop policy if exists employee_review_disputes_read_authorized on public.employee_review_disputes;
drop policy if exists employee_reviews_shared_career_read on public.employee_reviews;
drop policy if exists recruitment_jobs_read_authorized on public.recruitment_jobs;
drop policy if exists recruitment_applications_read_authorized on public.recruitment_applications;

revoke all on function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) from public, anon, authenticated;
revoke all on function public.share_employee_career_profile(uuid,integer) from public, anon, authenticated;
revoke all on function public.revoke_employee_career_profile(uuid) from public, anon, authenticated;
revoke all on function public.submit_employee_review_dispute(uuid,text) from public, anon, authenticated;
revoke all on function public.respond_employee_review_dispute(uuid,text,boolean) from public, anon, authenticated;

revoke all on function private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text) from public, anon, authenticated;
revoke all on function private.share_employee_career_profile_internal(uuid,integer) from public, anon, authenticated;
revoke all on function private.revoke_employee_career_profile_internal(uuid) from public, anon, authenticated;
revoke all on function private.submit_employee_review_dispute_internal(uuid,text) from public, anon, authenticated;
revoke all on function private.respond_employee_review_dispute_internal(uuid,text,boolean) from public, anon, authenticated;

revoke all on function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) from public, anon, authenticated;
revoke all on function public.update_recruitment_job_status(uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.create_recruitment_application(uuid,uuid,text,text,text,text) from public, anon, authenticated;
revoke all on function public.update_recruitment_application_stage(uuid,uuid,text,text) from public, anon, authenticated;

revoke all on function private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date) from public, anon, authenticated;
revoke all on function private.update_recruitment_job_status_internal(uuid,uuid,text) from public, anon, authenticated;
revoke all on function private.create_recruitment_application_internal(uuid,uuid,text,text,text,text) from public, anon, authenticated;
revoke all on function private.update_recruitment_application_stage_internal(uuid,uuid,text,text) from public, anon, authenticated;
