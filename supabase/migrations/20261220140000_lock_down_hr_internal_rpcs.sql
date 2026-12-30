-- Keep SECURITY DEFINER implementation routines private to trusted owners.
-- Public RPC wrappers remain callable by authenticated clients and execute as their owner.
alter function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) security definer;
alter function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) set search_path to '';
alter function public.update_recruitment_job_status(uuid,uuid,text) security definer;
alter function public.update_recruitment_job_status(uuid,uuid,text) set search_path to '';
alter function public.create_recruitment_application(uuid,uuid,text,text,text,text) security definer;
alter function public.create_recruitment_application(uuid,uuid,text,text,text,text) set search_path to '';
alter function public.update_recruitment_application_stage(uuid,uuid,text,text) security definer;
alter function public.update_recruitment_application_stage(uuid,uuid,text,text) set search_path to '';
alter function public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text) security definer;
alter function public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text) set search_path to '';
alter function public.update_employee_contract_status(uuid,uuid,text) security definer;
alter function public.update_employee_contract_status(uuid,uuid,text) set search_path to '';

revoke execute on function private.create_recruitment_job_internal(uuid,uuid,text,text,text,text,date) from public, anon, authenticated;
revoke execute on function private.update_recruitment_job_status_internal(uuid,uuid,text) from public, anon, authenticated;
revoke execute on function private.create_recruitment_application_internal(uuid,uuid,text,text,text,text) from public, anon, authenticated;
revoke execute on function private.update_recruitment_application_stage_internal(uuid,uuid,text,text) from public, anon, authenticated;
revoke execute on function private.create_employee_contract_internal(uuid,uuid,uuid,text,text,date,date,text) from public, anon, authenticated;
revoke execute on function private.update_employee_contract_status_internal(uuid,uuid,text) from public, anon, authenticated;

grant execute on function public.create_recruitment_job(uuid,uuid,text,text,text,text,date) to authenticated, service_role;
grant execute on function public.update_recruitment_job_status(uuid,uuid,text) to authenticated, service_role;
grant execute on function public.create_recruitment_application(uuid,uuid,text,text,text,text) to authenticated, service_role;
grant execute on function public.update_recruitment_application_stage(uuid,uuid,text,text) to authenticated, service_role;
grant execute on function public.create_employee_contract(uuid,uuid,uuid,text,text,date,date,text) to authenticated, service_role;
grant execute on function public.update_employee_contract_status(uuid,uuid,text) to authenticated, service_role;
