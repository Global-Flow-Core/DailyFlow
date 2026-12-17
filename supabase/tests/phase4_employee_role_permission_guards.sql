-- Phase 4 regression checks: employee role permission guardrails.
do $$
declare
  v_definition text;
  v_required_code text;
  v_employee_role uuid;
begin
  select pg_get_functiondef(
    'public.save_organization_role_permissions(uuid,uuid,uuid[])'::regprocedure
  ) into v_definition;

  foreach v_required_code in array array[
    'finance.read','finances.read','finance.manage',
    'expenses.read','expenses.manage','revenues.read','revenues.manage',
    'budgets.read','budgets.manage','invoices.read','invoices.manage',
    'quotes.read','quotes.manage','subscription.read','reports.read',
    'permissions.manage','members.manage','locations.manage','organization.manage',
    'employees.read','hr.read','hr.manage','contracts.hr.read','contracts.manage',
    'recruitment.read','recruitment.manage','reviews.manage','leaves.manage',
    'attendance.manage','career.manage'
  ] loop
    if position(quote_literal(v_required_code) in v_definition) = 0 then
      raise exception 'Employee role guard is missing restricted permission: %', v_required_code;
    end if;
  end loop;

  select id into v_employee_role from public.roles where code='employee';
  if v_employee_role is null then
    raise exception 'System employee role is missing';
  end if;

  if exists (
    select 1
    from public.role_permissions rp
    join public.permissions p on p.id=rp.permission_id
    where rp.role_id=v_employee_role
      and p.code in ('finance.read','finances.read','finance.manage','expenses.read',
                     'expenses.manage','revenues.read','revenues.manage','budgets.read',
                     'budgets.manage','reports.read','subscription.read')
  ) then
    raise exception 'Default employee role contains restricted financial permissions';
  end if;
end;
$$;
