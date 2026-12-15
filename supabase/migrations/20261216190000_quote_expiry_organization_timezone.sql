-- Keep quote expiry decisions aligned with the organization's local business date.
-- The public SECURITY INVOKER wrapper remains unchanged.

create or replace function private.update_quote_status_internal(
  p_organization_id uuid,
  p_location_id uuid,
  p_quote_id uuid,
  p_new_status text
)
returns table(result_quote_id uuid, new_status text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_valid_until date;
  v_timezone text;
  v_today date;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;

  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  if p_new_status not in ('accepted','rejected','cancelled') then
    raise exception 'invalid_quote_status' using errcode='22023';
  end if;

  select case
    when exists (
      select 1 from pg_catalog.pg_timezone_names z where z.name=o.timezone
    ) then o.timezone
    else 'Africa/Abidjan'
  end
  into v_timezone
  from public.organizations o
  where o.id=p_organization_id;

  if v_timezone is null then
    raise exception 'organization_not_found' using errcode='22023';
  end if;

  v_today := timezone(v_timezone, now())::date;

  select q.valid_until into v_valid_until
  from public.quotes q
  where q.id=p_quote_id
    and q.organization_id=p_organization_id
    and q.location_id=p_location_id
    and q.status='sent'
  for update;

  if not found then
    raise exception 'quote_not_updatable' using errcode='22023';
  end if;

  if p_new_status='accepted' and v_valid_until < v_today then
    raise exception 'quote_expired' using errcode='22023';
  end if;

  update public.quotes q
  set status=p_new_status,updated_at=now()
  where q.id=p_quote_id
    and q.organization_id=p_organization_id
    and q.location_id=p_location_id
    and q.status='sent';

  if not found then
    raise exception 'quote_not_updatable' using errcode='22023';
  end if;

  return query select p_quote_id,p_new_status;
end;
$function$;

revoke all on function private.update_quote_status_internal(uuid,uuid,uuid,text) from public,anon;
grant execute on function private.update_quote_status_internal(uuid,uuid,uuid,text) to authenticated,service_role;
