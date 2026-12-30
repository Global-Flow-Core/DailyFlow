-- Enforce whole-item quantities at the RPC boundary, not only through table constraints.
do $migration$
declare
  v_definition text;
begin
  select pg_get_functiondef('public.create_sale_draft(uuid,uuid,uuid,text,jsonb)'::regprocedure)
    into v_definition;
  if position('v_quantity<>round(v_quantity,3)' in v_definition)=0 then
    raise exception 'create_sale_draft validation pattern not found';
  end if;
  execute replace(v_definition,
    'v_quantity<>round(v_quantity,3)',
    'v_quantity<>trunc(v_quantity)');

  select pg_get_functiondef('public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)'::regprocedure)
    into v_definition;
  if position('if p_quantity_delta is null or p_quantity_delta = 0 then' in v_definition)=0 then
    raise exception 'record_inventory_movement validation pattern not found';
  end if;
  execute replace(v_definition,
    'if p_quantity_delta is null or p_quantity_delta = 0 then',
    'if p_quantity_delta is null or p_quantity_delta = 0 or p_quantity_delta <> trunc(p_quantity_delta) then');

  select pg_get_functiondef('public.record_supplier_inventory_purchase(uuid,uuid,uuid,uuid,numeric,text)'::regprocedure)
    into v_definition;
  if position('p_quantity<>round(p_quantity,3)' in v_definition)=0 then
    raise exception 'record_supplier_inventory_purchase validation pattern not found';
  end if;
  execute replace(v_definition,
    'p_quantity<>round(p_quantity,3)',
    'p_quantity<>trunc(p_quantity)');

  select pg_get_functiondef('public.transfer_inventory_between_locations(uuid,uuid,uuid,uuid,numeric,text)'::regprocedure)
    into v_definition;
  if position('p_quantity<>round(p_quantity,3)' in v_definition)=0 then
    raise exception 'transfer_inventory_between_locations validation pattern not found';
  end if;
  execute replace(v_definition,
    'p_quantity<>round(p_quantity,3)',
    'p_quantity<>trunc(p_quantity)');
end
$migration$;
