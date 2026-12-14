-- Prevent operational sales roles from receiving financial totals through RPC return values.
-- Keep the existing RPC signatures stable; return NULL for amounts unless the caller
-- has the explicit finances.read permission.

do $$
declare
  v_definition text;
  v_old text;
  v_new text;
begin
  v_definition := pg_get_functiondef(
    'public.create_sale_draft(uuid,uuid,uuid,text,jsonb)'::regprocedure
  );
  v_old := 'select v_sale.id, v_sale.sale_number, v_sale.currency, v_sale.total_minor;';
  v_new := 'select v_sale.id, v_sale.sale_number, v_sale.currency, case when private.has_permission(p_organization_id, ''finances.read'') then v_sale.total_minor else null end;';
  if position(v_old in v_definition) = 0 then
    raise exception 'create_sale_draft return expression not found; refusing unsafe migration';
  end if;
  execute replace(v_definition, v_old, v_new);
end;
$$;

do $$
declare
  v_definition text;
  v_old text;
  v_new text;
begin
  v_definition := pg_get_functiondef(
    'public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure
  );
  v_old := 'select v_sale.id,
           v_sale.sale_number,
           ''completed''::text,
           v_total_minor,
           p_payment_amount_minor,
           v_total_minor - p_payment_amount_minor;';
  v_new := 'select v_sale.id,
           v_sale.sale_number,
           ''completed''::text,
           case when private.has_permission(p_organization_id, ''finances.read'') then v_total_minor else null end,
           case when private.has_permission(p_organization_id, ''finances.read'') then p_payment_amount_minor else null end,
           case when private.has_permission(p_organization_id, ''finances.read'') then v_total_minor - p_payment_amount_minor else null end;';
  if position(v_old in v_definition) = 0 then
    raise exception 'complete_sale return expression not found; refusing unsafe migration';
  end if;
  execute replace(v_definition, v_old, v_new);
end;
$$;

-- Retire the legacy one-argument overload: the application uses the scoped six-argument RPC.
revoke execute on function public.complete_sale(uuid) from public, anon, authenticated;
