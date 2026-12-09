-- Applied to Supabase as migration 20261209134057.
-- Limit client inventory writes to the manual movement types exposed by the app.
-- The lower-level RPC remains available to trusted service-role maintenance only.
create or replace function public.record_manual_inventory_movement(
  p_organization_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_movement_type text,
  p_quantity_delta numeric,
  p_note text default null,
  p_reference_type text default null,
  p_reference_id uuid default null
)
returns table (
  movement_id uuid,
  quantity_on_hand numeric
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if p_movement_type not in ('opening', 'purchase', 'adjustment', 'return') then
    raise exception 'invalid_manual_movement_type' using errcode = '22023';
  end if;

  return query
    select m.movement_id, m.quantity_on_hand
      from public.record_inventory_movement(
        p_organization_id,
        p_location_id,
        p_product_id,
        p_movement_type,
        p_quantity_delta,
        p_note,
        p_reference_type,
        p_reference_id
      ) as m;
end;
$function$;

revoke all on function public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)
  from public, anon, authenticated;
revoke all on function public.record_manual_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)
  from public, anon;
grant execute on function public.record_manual_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)
  to authenticated;
grant execute on function public.record_manual_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)
  to service_role;

comment on function public.record_manual_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid) is
  'Client-facing inventory RPC restricted to opening, purchase, adjustment, and return movements; delegates authorization and stock invariants to the internal movement RPC.';
