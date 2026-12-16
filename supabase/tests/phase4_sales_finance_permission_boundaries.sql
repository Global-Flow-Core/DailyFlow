-- Phase 4 regression checks: sales operations vs finance privileges.
do $$
declare
  v_complete text;
  v_create text;
  v_payment text;
  v_void text;
  v_refund text;
  v_location_access text;
  v_accept_invite text;
  v_org_admin_access text;
  v_link_account text;
begin
  select pg_get_functiondef('public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure)
    into v_complete;
  select pg_get_functiondef('public.create_sale_draft(uuid,uuid,uuid,text,jsonb)'::regprocedure)
    into v_create;
  select pg_get_functiondef('public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)'::regprocedure)
    into v_payment;
  select pg_get_functiondef('public.void_sale_draft(uuid,uuid,uuid)'::regprocedure)
    into v_void;
  select pg_get_functiondef('private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text)'::regprocedure)
    into v_refund;
  select pg_get_functiondef('private.can_access_location(uuid)'::regprocedure)
    into v_location_access;
  select pg_get_functiondef('public.accept_employee_invitation(text)'::regprocedure)
    into v_accept_invite;
  select pg_get_functiondef('private.can_manage_org(uuid)'::regprocedure)
    into v_org_admin_access;
  select pg_get_functiondef('private.link_employee_account_internal(uuid,uuid,uuid)'::regprocedure)
    into v_link_account;

  if position('auth.uid()' in v_complete) = 0
     or position('sales.update' in v_complete) = 0
     or position('can_access_location' in v_complete) = 0
     or position('finances.read' in v_complete) = 0 then
    raise exception 'complete_sale auth, location, or financial result masking check missing';
  end if;

  if position('sales.create' in v_create) = 0
     or position('can_access_location' in v_create) = 0
     or position('finances.read' in v_create) = 0 then
    raise exception 'create_sale_draft permission checks missing';
  end if;

  if position('finances.read' in v_payment) = 0
     or position('sales.update' in v_payment) = 0
     or position('can_access_location' in v_payment) = 0 then
    raise exception 'record_sale_payment finance permission check missing';
  end if;

  if position('sales.update' in v_void) = 0
     or position('can_access_location' in v_void) = 0 then
    raise exception 'void_sale_draft permission checks missing';
  end if;

  if position('finances.read' in v_refund) = 0
     or position('sales.update' in v_refund) = 0
     or position('can_access_location' in v_refund) = 0 then
    raise exception 'refund permission checks missing';
  end if;

  if exists (
    select 1
    from public.role_permissions rp
    join public.roles r on r.id = rp.role_id
    join public.permissions p on p.id = rp.permission_id
    where r.is_system = true
      and r.code = 'employee'
      and p.code in ('finance.read', 'finances.read', 'finance.manage')
  ) then
    raise exception 'The default employee role must not have finance permissions';
  end if;

  if not has_column_privilege('authenticated', 'public.sales', 'id', 'SELECT')
     or not has_column_privilege('authenticated', 'public.sales', 'status', 'SELECT') then
    raise exception 'Authenticated users must read operational sale metadata';
  end if;

  if has_column_privilege('authenticated', 'public.sales', 'total_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'paid_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'discount_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'tax_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.sales', 'subtotal_minor', 'SELECT') then
    raise exception 'Financial sales columns must not be directly selectable by authenticated users';
  end if;

  if position('finances.read' in pg_get_functiondef(
    'public.get_sales_financial_rows(uuid,uuid)'::regprocedure
  )) = 0 then
    raise exception 'Financial sales RPC must retain its permission check';
  end if;

  if position('member_locations' in v_location_access) = 0
     or position('m.user_id' in v_location_access) = 0
     or position('m.status=''active''' in v_location_access) = 0 then
    raise exception 'Location access must be scoped to the authenticated active member assignments';
  end if;

  if position('invitation_locations' in v_accept_invite) = 0
     or position('member_locations' in v_accept_invite) = 0 then
    raise exception 'Accepted employee invitations must copy only invited locations to member access';
  end if;

  if position('r.code in (''owner'',''admin'')' in v_org_admin_access) = 0 then
    raise exception 'Organization-wide location bypass must be restricted to owner/admin roles';
  end if;

  if position('private.can_access_location' in v_link_account) = 0
     or position('employee_account_already_linked' in v_link_account) = 0 then
    raise exception 'Employee account linking must enforce location scope and prevent duplicate account links';
  end if;
end;
$$;
