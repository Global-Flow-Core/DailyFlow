-- Keep budget mutation endpoints SECURITY INVOKER, with privileged logic
-- retained in private helpers that perform the existing permission checks.

alter function public.create_budget(uuid,uuid,text,bigint,text,date,date,text) set schema private;
alter function private.create_budget(uuid,uuid,text,bigint,text,date,date,text) rename to create_budget_internal;
alter function public.archive_budget(uuid,uuid,uuid) set schema private;
alter function private.archive_budget(uuid,uuid,uuid) rename to archive_budget_internal;
alter function public.update_budget_target(uuid,uuid,uuid,bigint,text) set schema private;
alter function private.update_budget_target(uuid,uuid,uuid,bigint,text) rename to update_budget_target_internal;

revoke all on function private.create_budget_internal(uuid,uuid,text,bigint,text,date,date,text) from public,anon;
revoke all on function private.archive_budget_internal(uuid,uuid,uuid) from public,anon;
revoke all on function private.update_budget_target_internal(uuid,uuid,uuid,bigint,text) from public,anon;
grant execute on function private.create_budget_internal(uuid,uuid,text,bigint,text,date,date,text) to authenticated,service_role;
grant execute on function private.archive_budget_internal(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function private.update_budget_target_internal(uuid,uuid,uuid,bigint,text) to authenticated,service_role;

create function public.create_budget(
  p_organization_id uuid,p_location_id uuid,p_category text,p_amount_minor bigint,
  p_currency text,p_period_start date,p_period_end date,p_notes text default null
)
returns table(budget_id uuid)
language sql security invoker set search_path=''
as $function$
  select * from private.create_budget_internal(
    p_organization_id,p_location_id,p_category,p_amount_minor,p_currency,p_period_start,p_period_end,p_notes
  );
$function$;

create function public.archive_budget(
  p_organization_id uuid,p_location_id uuid,p_budget_id uuid
)
returns void
language sql security invoker set search_path=''
as $function$
  select private.archive_budget_internal(p_organization_id,p_location_id,p_budget_id);
$function$;

create function public.update_budget_target(
  p_organization_id uuid,p_location_id uuid,p_budget_id uuid,p_amount_minor bigint,p_notes text default null
)
returns void
language sql security invoker set search_path=''
as $function$
  select private.update_budget_target_internal(
    p_organization_id,p_location_id,p_budget_id,p_amount_minor,p_notes
  );
$function$;

revoke all on function public.create_budget(uuid,uuid,text,bigint,text,date,date,text) from public,anon;
revoke all on function public.archive_budget(uuid,uuid,uuid) from public,anon;
revoke all on function public.update_budget_target(uuid,uuid,uuid,bigint,text) from public,anon;
grant execute on function public.create_budget(uuid,uuid,text,bigint,text,date,date,text) to authenticated,service_role;
grant execute on function public.archive_budget(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function public.update_budget_target(uuid,uuid,uuid,bigint,text) to authenticated,service_role;

comment on function public.create_budget(uuid,uuid,text,bigint,text,date,date,text) is
  'SECURITY INVOKER wrapper; delegates budget creation to a private helper with finance.manage and location checks.';
comment on function public.archive_budget(uuid,uuid,uuid) is
  'SECURITY INVOKER wrapper; delegates budget archiving to a private helper with finance.manage and location checks.';
comment on function public.update_budget_target(uuid,uuid,uuid,bigint,text) is
  'SECURITY INVOKER wrapper; delegates audited budget target updates to a private helper with finance.manage and location checks.';
