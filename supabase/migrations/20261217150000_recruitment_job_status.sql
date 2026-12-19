create or replace function private.update_recruitment_job_status_internal(p_organization_id uuid,p_job_id uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'recruitment.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_status not in ('draft','open','closed') then raise exception 'invalid_recruitment_status' using errcode='22023'; end if;
 update public.recruitment_jobs j set status=p_status,updated_at=now()
 where j.id=p_job_id and j.organization_id=p_organization_id
   and private.can_access_location(j.location_id)
   and (p_status<>'open' or j.closing_date is null or j.closing_date>=current_date);
 if not found then raise exception 'job_not_found_or_forbidden_or_expired' using errcode='P0002'; end if;
end;
$$;
revoke all on function private.update_recruitment_job_status_internal(uuid,uuid,text) from public,anon;
grant execute on function private.update_recruitment_job_status_internal(uuid,uuid,text) to authenticated,service_role;
create function public.update_recruitment_job_status(p_organization_id uuid,p_job_id uuid,p_status text)
returns void language sql security invoker set search_path=''
as $$ select private.update_recruitment_job_status_internal(p_organization_id,p_job_id,p_status); $$;
revoke all on function public.update_recruitment_job_status(uuid,uuid,text) from public,anon;
grant execute on function public.update_recruitment_job_status(uuid,uuid,text) to authenticated,service_role;
