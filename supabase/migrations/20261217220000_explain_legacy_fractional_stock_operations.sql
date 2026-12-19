-- Give stock managers actionable errors when old fractional balances block whole-item operations.
do $migration$
declare
  v_definition text;
begin
  select pg_get_functiondef('public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure)
    into v_definition;
  if position('if not found or v_level.quantity_on_hand-v_level.quantity_reserved<v_item.quantity then' in v_definition)=0 then
    raise exception 'complete_sale stock check pattern not found';
  end if;
  execute replace(v_definition,
    'if not found or v_level.quantity_on_hand-v_level.quantity_reserved<v_item.quantity then raise exception ''insufficient_stock'' using errcode=''P0001''; end if;',
    'if not found then raise exception ''insufficient_stock'' using errcode=''P0001''; end if; ' ||
    'if v_level.quantity_on_hand<>trunc(v_level.quantity_on_hand) or v_level.quantity_reserved<>trunc(v_level.quantity_reserved) then raise exception ''stock_requires_reconciliation'' using errcode=''22023''; end if; ' ||
    'if v_level.quantity_on_hand-v_level.quantity_reserved<v_item.quantity then raise exception ''insufficient_stock'' using errcode=''P0001''; end if;');

  select pg_get_functiondef('public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)'::regprocedure)
    into v_definition;
  if position('insert into public.inventory_levels (organization_id, location_id, product_id, quantity_on_hand, quantity_reserved)' in v_definition)=0 then
    raise exception 'record_inventory_movement insert pattern not found';
  end if;
  execute replace(v_definition,
    'insert into public.inventory_levels (organization_id, location_id, product_id, quantity_on_hand, quantity_reserved)',
    'if exists (select 1 from public.inventory_levels il where il.organization_id=p_organization_id and il.location_id=p_location_id and il.product_id=p_product_id and (il.quantity_on_hand<>trunc(il.quantity_on_hand) or il.quantity_reserved<>trunc(il.quantity_reserved))) then raise exception ''stock_requires_reconciliation'' using errcode=''22023''; end if; ' ||
    'insert into public.inventory_levels (organization_id, location_id, product_id, quantity_on_hand, quantity_reserved)');

  select pg_get_functiondef('public.record_supplier_inventory_purchase(uuid,uuid,uuid,uuid,numeric,text)'::regprocedure)
    into v_definition;
  if position('insert into public.inventory_levels(organization_id,location_id,product_id,quantity_on_hand,quantity_reserved)' in v_definition)=0 then
    raise exception 'record_supplier_inventory_purchase insert pattern not found';
  end if;
  execute replace(v_definition,
    'insert into public.inventory_levels(organization_id,location_id,product_id,quantity_on_hand,quantity_reserved)',
    'if exists (select 1 from public.inventory_levels il where il.organization_id=p_organization_id and il.location_id=p_location_id and il.product_id=p_product_id and (il.quantity_on_hand<>trunc(il.quantity_on_hand) or il.quantity_reserved<>trunc(il.quantity_reserved))) then raise exception ''stock_requires_reconciliation'' using errcode=''22023''; end if; ' ||
    'insert into public.inventory_levels(organization_id,location_id,product_id,quantity_on_hand,quantity_reserved)');

  select pg_get_functiondef('public.transfer_inventory_between_locations(uuid,uuid,uuid,uuid,numeric,text)'::regprocedure)
    into v_definition;
  if position('if not found or v_source_level.quantity_on_hand-v_source_level.quantity_reserved<p_quantity then' in v_definition)=0 then
    raise exception 'transfer source check pattern not found';
  end if;
  v_definition := replace(v_definition,
    'if not found or v_source_level.quantity_on_hand-v_source_level.quantity_reserved<p_quantity then raise exception ''insufficient_stock'' using errcode=''P0001''; end if;',
    'if not found then raise exception ''insufficient_stock'' using errcode=''P0001''; end if; ' ||
    'if v_source_level.quantity_on_hand<>trunc(v_source_level.quantity_on_hand) or v_source_level.quantity_reserved<>trunc(v_source_level.quantity_reserved) then raise exception ''stock_requires_reconciliation'' using errcode=''22023''; end if; ' ||
    'if v_source_level.quantity_on_hand-v_source_level.quantity_reserved<p_quantity then raise exception ''insufficient_stock'' using errcode=''P0001''; end if;');
  if position('update public.inventory_levels set quantity_on_hand=quantity_on_hand-p_quantity' in v_definition)=0 then
    raise exception 'transfer destination check insertion pattern not found';
  end if;
  execute replace(v_definition,
    'update public.inventory_levels set quantity_on_hand=quantity_on_hand-p_quantity',
    'if exists (select 1 from public.inventory_levels il where il.organization_id=p_organization_id and il.location_id=p_destination_location_id and il.product_id=p_product_id and (il.quantity_on_hand<>trunc(il.quantity_on_hand) or il.quantity_reserved<>trunc(il.quantity_reserved))) then raise exception ''stock_requires_reconciliation'' using errcode=''22023''; end if; ' ||
    'update public.inventory_levels set quantity_on_hand=quantity_on_hand-p_quantity');
end
$migration$;
