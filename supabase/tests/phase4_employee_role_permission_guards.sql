-- Regression checks: default employee visibility and selective owner grants.
do $$
declare
  v_definition text;
  v_employee_role uuid;
  v_employee_guard_position integer;
  v_finance_guard_position integer;
begin
  select pg_get_functiondef(
    'public.save_organization_role_permissions(uuid,uuid,uuid[])'::regprocedure
  ) into v_definition;

  if position(quote_literal('permissions.manage') in v_definition)=0
     or position(quote_literal('members.manage') in v_definition)=0
     or position(quote_literal('organization.manage') in v_definition)=0
     or position(quote_literal('locations.manage') in v_definition)=0 then
    raise exception 'Core organization administration protections are missing';
  end if;

  -- Financial access must remain configurable for non-employee roles.
  -- The function may mention financial permission codes only inside its
  -- explicit employee-role rejection guard.
  v_employee_guard_position := position('v_role_code=''employee'' and exists' in v_definition);
  v_finance_guard_position := position(quote_literal('finance.read') in v_definition);
  if v_employee_guard_position=0
     or v_finance_guard_position=0
     or v_finance_guard_position < v_employee_guard_position
     or position(quote_literal('expenses.read') in v_definition) < v_employee_guard_position then
    raise exception 'Financial permissions must remain configurable except for the employee role';
  end if;

  select id into v_employee_role from public.roles where code='employee';
  if v_employee_role is null then raise exception 'System employee role is missing'; end if;

  if not exists (
    select 1 from public.role_permissions rp
    join public.permissions p on p.id=rp.permission_id
    where rp.role_id=v_employee_role and p.code='sales.own_amounts.read'
  ) then
    raise exception 'Default employee role must be able to view own sales totals';
  end if;

  if exists (
    select 1 from public.role_permissions rp
    join public.permissions p on p.id=rp.permission_id
    where rp.role_id=v_employee_role
      and p.code in ('finance.read','finances.read','finance.manage','expenses.read',
        'expenses.manage','revenues.read','revenues.manage','budgets.read',
        'budgets.manage','reports.read','subscription.read')
  ) then
    raise exception 'Default employee role contains company-wide financial permissions';
  end if;
end;
$$;
