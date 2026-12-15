create or replace function public.void_sale_draft(
  p_organization_id uuid,
  p_location_id uuid,
  p_sale_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sale public.sales%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if not private.has_permission(p_organization_id, 'sales.update')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select s.* into v_sale
  from public.sales s
  where s.id = p_sale_id
    and s.organization_id = p_organization_id
    and s.location_id = p_location_id
  for update;

  if not found then
    raise exception 'sale_not_found' using errcode = 'P0002';
  end if;

  if v_sale.status <> 'draft' then
    raise exception 'sale_not_draft' using errcode = '22023';
  end if;

  if v_sale.paid_minor <> 0 or exists (
    select 1 from public.sale_payments sp
    where sp.sale_id = v_sale.id
      and sp.organization_id = p_organization_id
      and sp.location_id = p_location_id
  ) then
    raise exception 'sale_has_payments' using errcode = '22023';
  end if;

  update public.sales
  set status = 'voided', updated_at = now()
  where id = v_sale.id
    and organization_id = p_organization_id
    and location_id = p_location_id;
end;
$function$;

revoke all on function public.void_sale_draft(uuid,uuid,uuid) from public, anon;
grant execute on function public.void_sale_draft(uuid,uuid,uuid) to authenticated;
