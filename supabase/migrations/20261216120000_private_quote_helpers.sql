alter function public.create_quote(uuid,uuid,uuid,date,date,jsonb,text) set schema private;
alter function private.create_quote(uuid,uuid,uuid,date,date,jsonb,text) rename to create_quote_internal;
revoke all on function private.create_quote_internal(uuid,uuid,uuid,date,date,jsonb,text) from public,anon;
grant execute on function private.create_quote_internal(uuid,uuid,uuid,date,date,jsonb,text) to authenticated,service_role;
create function public.create_quote(p_organization_id uuid,p_location_id uuid,p_customer_id uuid,p_issue_date date,p_valid_until date,p_items jsonb,p_notes text default null)
returns table(quote_id uuid,quote_number text,total_minor bigint)
language sql security invoker set search_path=''
as $function$ select * from private.create_quote_internal(p_organization_id,p_location_id,p_customer_id,p_issue_date,p_valid_until,p_items,p_notes); $function$;
revoke all on function public.create_quote(uuid,uuid,uuid,date,date,jsonb,text) from public,anon;
grant execute on function public.create_quote(uuid,uuid,uuid,date,date,jsonb,text) to authenticated,service_role;

alter function public.update_quote_status(uuid,uuid,uuid,text) set schema private;
alter function private.update_quote_status(uuid,uuid,uuid,text) rename to update_quote_status_internal;
revoke all on function private.update_quote_status_internal(uuid,uuid,uuid,text) from public,anon;
grant execute on function private.update_quote_status_internal(uuid,uuid,uuid,text) to authenticated,service_role;
create function public.update_quote_status(p_organization_id uuid,p_location_id uuid,p_quote_id uuid,p_new_status text)
returns table(result_quote_id uuid,new_status text)
language sql security invoker set search_path=''
as $function$ select * from private.update_quote_status_internal(p_organization_id,p_location_id,p_quote_id,p_new_status); $function$;
revoke all on function public.update_quote_status(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.update_quote_status(uuid,uuid,uuid,text) to authenticated,service_role;
comment on function public.create_quote(uuid,uuid,uuid,date,date,jsonb,text) is 'SECURITY INVOKER API wrapper; private helper validates finance.manage, location access and quote lines.';
comment on function public.update_quote_status(uuid,uuid,uuid,text) is 'SECURITY INVOKER API wrapper; private helper validates finance.manage, location access and quote lifecycle including expiry.';
