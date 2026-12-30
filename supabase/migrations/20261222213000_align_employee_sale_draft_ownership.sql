-- Employees with personal sales-total access may complete or cancel only their own drafts.
-- Other operational managers keep the existing establishment-wide sales.update workflow.
do $migration$
declare
  v_definition text;
  v_old text := 'if not private.has_permission(p_organization_id,''sales.manage'') and v_sale.created_by <> (select auth.uid()) then raise exception ''forbidden'' using errcode=''42501''; end if;';
  v_new text := 'if private.has_permission(p_organization_id,''sales.own_amounts.read'') and v_sale.created_by <> (select auth.uid()) then raise exception ''forbidden'' using errcode=''42501''; end if;';
begin
  select pg_get_functiondef('public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure) into v_definition;
  if position(v_old in v_definition)=0 then raise exception 'complete_sale owner guard did not match'; end if;
  execute replace(v_definition,v_old,v_new);

  select pg_get_functiondef('public.void_sale_draft(uuid,uuid,uuid)'::regprocedure) into v_definition;
  if position(v_old in v_definition)=0 then raise exception 'void_sale_draft owner guard did not match'; end if;
  execute replace(v_definition,v_old,v_new);
end;
$migration$;
