-- Regression checks for employee sales privacy and draft ownership.
do $$
declare
  v_sales_policy text;
  v_operational text;
  v_complete text;
  v_void text;
begin
  select pg_get_expr(pol.polqual, pol.polrelid)
    into v_sales_policy
  from pg_policy pol
  where pol.polrelid = 'public.sales'::regclass
    and pol.polname = 'sales_select';

  if v_sales_policy is null
     or position('finances.read' in v_sales_policy) = 0
     or position('can_access_location' in v_sales_policy) = 0 then
    raise exception 'Raw sales rows must require finance permission and accessible location';
  end if;

  select pg_get_functiondef('public.get_sales_operational_rows(uuid,uuid)'::regprocedure)
    into v_operational;
  if position('auth.uid()' in v_operational) = 0
     or position('sales.read' in v_operational) = 0
     or position('can_access_location' in v_operational) = 0
     or position('locations' in v_operational) = 0
     or position('total_minor' in v_operational) > 0
     or position('paid_minor' in v_operational) > 0
     or position('customer_id' in v_operational) > 0 then
    raise exception 'Operational sales projection must be permission- and location-scoped and omit sensitive columns';
  end if;

  if has_function_privilege('anon', 'public.get_sales_operational_rows(uuid,uuid)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.get_sales_operational_rows(uuid,uuid)', 'EXECUTE') then
    raise exception 'Operational sales RPC grants are incorrect';
  end if;

  select pg_get_functiondef('public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure)
    into v_complete;
  select pg_get_functiondef('public.void_sale_draft(uuid,uuid,uuid)'::regprocedure)
    into v_void;

  if position('sales.own_amounts.read' in v_complete) = 0
     or position('created_by is distinct from' in v_complete) = 0 then
    raise exception 'Employees must not complete another member''s draft sale';
  end if;
  if position('sales.own_amounts.read' in v_void) = 0
     or position('created_by is distinct from' in v_void) = 0 then
    raise exception 'Employees must not cancel another member''s draft sale';
  end if;

  if has_column_privilege('authenticated', 'public.sales', 'total_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'paid_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'discount_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'tax_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'subtotal_minor', 'SELECT') then
    raise exception 'Financial sales columns must remain unavailable to direct authenticated reads';
  end if;
end;
$$;
