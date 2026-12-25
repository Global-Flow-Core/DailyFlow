-- Keep privileged HR mutation bodies in the non-exposed private schema.
alter function public.link_employee_account(uuid,uuid,uuid) set schema private;
alter function private.link_employee_account(uuid,uuid,uuid) rename to link_employee_account_internal;
revoke all on function private.link_employee_account_internal(uuid,uuid,uuid) from public,anon;
grant execute on function private.link_employee_account_internal(uuid,uuid,uuid) to authenticated,service_role;
create function public.link_employee_account(p_organization_id uuid,p_employee_id uuid,p_user_id uuid)
returns void language sql security invoker set search_path=''
as $$ select private.link_employee_account_internal(p_organization_id,p_employee_id,p_user_id); $$;
revoke all on function public.link_employee_account(uuid,uuid,uuid) from public,anon;
grant execute on function public.link_employee_account(uuid,uuid,uuid) to authenticated,service_role;

alter function public.record_employee_attendance(uuid,uuid,uuid,text) set schema private;
alter function private.record_employee_attendance(uuid,uuid,uuid,text) rename to record_employee_attendance_internal;
revoke all on function private.record_employee_attendance_internal(uuid,uuid,uuid,text) from public,anon;
grant execute on function private.record_employee_attendance_internal(uuid,uuid,uuid,text) to authenticated,service_role;
create function public.record_employee_attendance(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_action text)
returns uuid language sql security invoker set search_path=''
as $$ select private.record_employee_attendance_internal(p_organization_id,p_employee_id,p_location_id,p_action); $$;
revoke all on function public.record_employee_attendance(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.record_employee_attendance(uuid,uuid,uuid,text) to authenticated,service_role;

alter function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) set schema private;
alter function private.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) rename to create_employee_leave_request_internal;
revoke all on function private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text) from public,anon;
grant execute on function private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text) to authenticated,service_role;
create function public.create_employee_leave_request(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_leave_type text,p_start_date date,p_end_date date,p_reason text default null)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_employee_leave_request_internal(p_organization_id,p_employee_id,p_location_id,p_leave_type,p_start_date,p_end_date,p_reason); $$;
revoke all on function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) from public,anon;
grant execute on function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) to authenticated,service_role;

alter function public.review_employee_leave_request(uuid,uuid,text,text) set schema private;
alter function private.review_employee_leave_request(uuid,uuid,text,text) rename to review_employee_leave_request_internal;
revoke all on function private.review_employee_leave_request_internal(uuid,uuid,text,text) from public,anon;
grant execute on function private.review_employee_leave_request_internal(uuid,uuid,text,text) to authenticated,service_role;
create function public.review_employee_leave_request(p_organization_id uuid,p_request_id uuid,p_decision text,p_review_note text default null)
returns void language sql security invoker set search_path=''
as $$ select private.review_employee_leave_request_internal(p_organization_id,p_request_id,p_decision,p_review_note); $$;
revoke all on function public.review_employee_leave_request(uuid,uuid,text,text) from public,anon;
grant execute on function public.review_employee_leave_request(uuid,uuid,text,text) to authenticated,service_role;

alter function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) set schema private;
alter function private.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) rename to create_employee_review_internal;
revoke all on function private.create_employee_review_internal(uuid,uuid,uuid,date,date,integer,text,text,text) from public,anon;
grant execute on function private.create_employee_review_internal(uuid,uuid,uuid,date,date,integer,text,text,text) to authenticated,service_role;
create function public.create_employee_review(p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_period_start date,p_period_end date,p_overall_rating integer,p_strengths text,p_improvement_areas text,p_manager_comments text default null)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_employee_review_internal(p_organization_id,p_employee_id,p_location_id,p_period_start,p_period_end,p_overall_rating,p_strengths,p_improvement_areas,p_manager_comments); $$;
revoke all on function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) from public,anon;
grant execute on function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) to authenticated,service_role;

comment on function public.link_employee_account(uuid,uuid,uuid) is 'SECURITY INVOKER wrapper; private helper requires hr.manage and an active organization member.';
comment on function public.record_employee_attendance(uuid,uuid,uuid,text) is 'SECURITY INVOKER wrapper; private helper validates employee identity, assignment, and local work date.';
comment on function public.create_employee_leave_request(uuid,uuid,uuid,text,date,date,text) is 'SECURITY INVOKER wrapper; private helper validates ownership, permissions, and overlapping leave dates.';
comment on function public.review_employee_leave_request(uuid,uuid,text,text) is 'SECURITY INVOKER wrapper; private helper requires leaves.manage and an accessible pending request.';
comment on function public.create_employee_review(uuid,uuid,uuid,date,date,integer,text,text,text) is 'SECURITY INVOKER wrapper; private helper requires reviews.manage and validates the employee assignment.';
