-- Prevent expired quotations from being accepted through a direct RPC call.
-- Rejection and cancellation remain available for sent quotations after expiry.

create or replace function public.update_quote_status(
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

  if p_new_status='accepted' and v_valid_until < current_date then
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

revoke all on function public.update_quote_status(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.update_quote_status(uuid,uuid,uuid,text) to authenticated,service_role;
