-- A NULL creator must never bypass the personal draft ownership guard.
do $migration$
declare
  v_definition text;
  v_old text := 'v_sale.created_by <> (select auth.uid())';
  v_new text := 'v_sale.created_by is distinct from (select auth.uid())';
begin
  select pg_get_functiondef('public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure) into v_definition;
  if position(v_old in v_definition)=0 then raise exception 'complete_sale ownership comparison not found'; end if;
  execute replace(v_definition,v_old,v_new);

  select pg_get_functiondef('public.void_sale_draft(uuid,uuid,uuid)'::regprocedure) into v_definition;
  if position(v_old in v_definition)=0 then raise exception 'void_sale_draft ownership comparison not found'; end if;
  execute replace(v_definition,v_old,v_new);
end;
$migration$;
