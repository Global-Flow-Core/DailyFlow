-- Route HR self-service and management RPC calls through hardened public wrappers.
-- The wrappers execute as their owner with an empty search_path; implementation
-- functions are no longer directly callable by application roles.
alter function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) security definer;
alter function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) set search_path to '';
alter function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) security definer;
alter function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) set search_path to '';
alter function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) security definer;
alter function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) set search_path to '';
alter function public.link_employee_account(uuid,uuid,uuid) security definer;
alter function public.link_employee_account(uuid,uuid,uuid) set search_path to '';
alter function public.record_employee_attendance(uuid,uuid,uuid,text) security definer;
alter function public.record_employee_attendance(uuid,uuid,uuid,text) set search_path to '';
alter function public.respond_employee_review_dispute(uuid,text,boolean) security definer;
alter function public.respond_employee_review_dispute(uuid,text,boolean) set search_path to '';
alter function public.review_employee_leave_request(uuid,uuid,text,text) security definer;
alter function public.review_employee_leave_request(uuid,uuid,text,text) set search_path to '';
alter function public.revoke_employee_career_profile(uuid) security definer;
alter function public.revoke_employee_career_profile(uuid) set search_path to '';
alter function public.share_employee_career_profile(uuid,integer) security definer;
alter function public.share_employee_career_profile(uuid,integer) set search_path to '';
alter function public.submit_employee_review_dispute(uuid,text) security definer;
alter function public.submit_employee_review_dispute(uuid,text) set search_path to '';

revoke execute on function private.create_employee_career_history_internal(uuid,uuid,uuid,text,text,text,date,date,text) from public, anon, authenticated;
revoke execute on function private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text) from public, anon, authenticated;
revoke execute on function private.create_employee_review_internal(uuid,uuid,uuid,date,date,integer,text,text,text) from public, anon, authenticated;
revoke execute on function private.link_employee_account_internal(uuid,uuid,uuid) from public, anon, authenticated;
revoke execute on function private.record_employee_attendance_internal(uuid,uuid,uuid,text) from public, anon, authenticated;
revoke execute on function private.respond_employee_review_dispute_internal(uuid,text,boolean) from public, anon, authenticated;
revoke execute on function private.review_employee_leave_request_internal(uuid,uuid,text,text) from public, anon, authenticated;
revoke execute on function private.revoke_employee_career_profile_internal(uuid) from public, anon, authenticated;
revoke execute on function private.share_employee_career_profile_internal(uuid,integer) from public, anon, authenticated;
revoke execute on function private.submit_employee_review_dispute_internal(uuid,text) from public, anon, authenticated;

grant execute on function public.create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text) to authenticated, service_role;
grant execute on function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) to authenticated, service_role;
grant execute on function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) to authenticated, service_role;
grant execute on function public.link_employee_account(uuid,uuid,uuid) to authenticated, service_role;
grant execute on function public.record_employee_attendance(uuid,uuid,uuid,text) to authenticated, service_role;
grant execute on function public.respond_employee_review_dispute(uuid,text,boolean) to authenticated, service_role;
grant execute on function public.review_employee_leave_request(uuid,uuid,text,text) to authenticated, service_role;
grant execute on function public.revoke_employee_career_profile(uuid) to authenticated, service_role;
grant execute on function public.share_employee_career_profile(uuid,integer) to authenticated, service_role;
grant execute on function public.submit_employee_review_dispute(uuid,text) to authenticated, service_role;
