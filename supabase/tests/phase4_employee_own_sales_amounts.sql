-- Employee personal sales amount access must never expose company-wide rows.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef(
    'public.get_own_sales_amount_rows(uuid,uuid)'::regprocedure
  ) into v_definition;

  if position('sales.own_amounts.read' in v_definition)=0
     or position('sales.read' in v_definition)=0
     or position('can_access_location' in v_definition)=0
     or position('s.created_by = auth.uid()' in v_definition)=0 then
    raise exception 'Own sales RPC is missing its permission, location or seller ownership checks';
  end if;

  if position('s.total_minor' in v_definition)=0
     or position('s.paid_minor' in v_definition)>0 then
    raise exception 'Own sales RPC must return sale totals without payment/balance details';
  end if;

  if has_function_privilege('anon','public.get_own_sales_amount_rows(uuid,uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_own_sales_amount_rows(uuid,uuid)','EXECUTE') then
    raise exception 'Own sales RPC grants are not correctly restricted';
  end if;
end;
$$;
