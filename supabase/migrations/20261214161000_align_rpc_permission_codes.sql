-- Align SECURITY DEFINER RPC checks with the granular permissions used by the app.
-- This preserves each existing function body and changes only the permission predicate.
-- Abort if a deployed function differs from the audited source instead of guessing.
begin;

do $$
declare
  v_definition text;
  v_updated text;
  v_old text;
  v_new text;
begin
  -- Draft creation is a create operation, not a generic sales-management operation.
  v_definition := pg_get_functiondef('public.create_sale_draft(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  v_updated := replace(v_definition,
    'private.has_permission(p_organization_id, ''sales.manage'')',
    'private.has_permission(p_organization_id, ''sales.create'')');
  if v_updated = v_definition then raise exception 'create_sale_draft_permission_pattern_not_found'; end if;
  execute v_updated;

  -- Finalization changes sale state and stock, so it requires sales.update.
  v_definition := pg_get_functiondef('public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure);
  v_updated := replace(v_definition,
    'private.has_permission(p_organization_id, ''sales.manage'')',
    'private.has_permission(p_organization_id, ''sales.update'')');
  if v_updated = v_definition then raise exception 'complete_sale_scoped_permission_pattern_not_found'; end if;
  execute v_updated;

  -- Retain the legacy overload's own organization-scoped check as well.
  v_definition := pg_get_functiondef('public.complete_sale(uuid)'::regprocedure);
  v_updated := replace(v_definition,
    'private.has_permission(v_sale.organization_id, ''sales.manage'')',
    'private.has_permission(v_sale.organization_id, ''sales.update'')');
  if v_updated = v_definition then raise exception 'complete_sale_legacy_permission_pattern_not_found'; end if;
  execute v_updated;

  -- Payment recording is financial: require both the sales action and finance visibility.
  v_definition := pg_get_functiondef('public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)'::regprocedure);
  v_old := 'if not private.has_permission(p_organization_id, ''sales.manage'')' || E'\n'
        || '     or not private.can_access_location(p_location_id) then';
  v_new := 'if not private.has_permission(p_organization_id, ''sales.update'')' || E'\n'
        || '     or not private.has_permission(p_organization_id, ''finances.read'')' || E'\n'
        || '     or not private.can_access_location(p_location_id) then';
  v_updated := replace(v_definition, v_old, v_new);
  if v_updated = v_definition then raise exception 'record_sale_payment_permission_pattern_not_found'; end if;
  execute v_updated;

  -- Inventory movement permission uses the same stock.manage code as the UI/actions.
  v_definition := pg_get_functiondef('public.record_inventory_movement(uuid,uuid,uuid,text,numeric,text,text,uuid)'::regprocedure);
  v_updated := replace(v_definition,
    'private.has_permission(p_organization_id, ''inventory.manage'')',
    'private.has_permission(p_organization_id, ''stock.manage'')');
  if v_updated = v_definition then raise exception 'record_inventory_movement_permission_pattern_not_found'; end if;
  execute v_updated;

  -- Financial reports must use the canonical plural permission code.
  v_definition := pg_get_functiondef('public.get_finance_report_summary(uuid,uuid,date,date)'::regprocedure);
  v_updated := replace(v_definition,
    'private.has_permission(p_organization_id, ''finance.read'')',
    'private.has_permission(p_organization_id, ''finances.read'')');
  if v_updated = v_definition then raise exception 'finance_report_permission_pattern_not_found'; end if;
  execute v_updated;
end;
$$;

commit;
