-- Regression checks: default employee visibility and selective owner grants.
do $$
declare
  v_definition text;
  v_employee_role uuid;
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

  if position('finance.read' in v_definition)>0
     or position('finances.read' in v_definition)>0
     or position('expenses.read' in v_definition)>0 then
    raise exception 'Financial permissions must be selectively grantable by the owner';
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
