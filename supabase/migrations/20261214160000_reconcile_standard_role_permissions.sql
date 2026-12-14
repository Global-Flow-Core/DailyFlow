-- Reconcile legacy global role grants with the granular DailyFlow access model.
-- Earlier defaults were additive and left broad legacy permissions (finance.read,
-- sales.manage, inventory.manage) on non-owner roles. This migration replaces
-- those four standard role grant sets. Organization-specific overrides are untouched.
begin;

delete from public.role_permissions rp
using public.roles r
where rp.role_id = r.id
  and r.code in ('admin', 'manager', 'employee', 'viewer');

with default_grants(role_code, permission_code) as (
  values
    -- Admin: broad operations and team administration, never financial/subscription data.
    ('admin','sales.read'), ('admin','sales.create'), ('admin','sales.update'),
    ('admin','products.read'), ('admin','products.manage'),
    ('admin','categories.read'), ('admin','categories.manage'),
    ('admin','stock.read'), ('admin','stock.manage'),
    ('admin','customers.read'), ('admin','customers.manage'),
    ('admin','suppliers.read'), ('admin','suppliers.manage'),
    ('admin','locations.read'), ('admin','members.read'), ('admin','members.manage'),
    ('admin','employees.read'), ('admin','permissions.read'), ('admin','permissions.manage'),
    ('admin','connect.read'), ('admin','notifications.read'), ('admin','settings.read'),
    ('admin','promotions.read'), ('admin','promotions.manage'),
    ('admin','feedback.read'), ('admin','feedback.manage'),

    -- Manager: site-level operational supervision, no finance, HR or subscriptions.
    ('manager','sales.read'), ('manager','sales.create'), ('manager','sales.update'),
    ('manager','products.read'), ('manager','categories.read'),
    ('manager','stock.read'), ('manager','stock.manage'),
    ('manager','customers.read'), ('manager','suppliers.read'),
    ('manager','locations.read'), ('manager','connect.read'), ('manager','notifications.read'),

    -- Employee: operational sales and stock only; no customer directory or company data.
    ('employee','sales.read'), ('employee','sales.create'), ('employee','sales.update'),
    ('employee','products.read'), ('employee','categories.read'), ('employee','stock.read'),
    ('employee','locations.read'), ('employee','connect.read'), ('employee','notifications.read'),

    -- Viewer: operational read-only access.
    ('viewer','sales.read'), ('viewer','products.read'), ('viewer','categories.read'),
    ('viewer','stock.read'), ('viewer','locations.read'),
    ('viewer','connect.read'), ('viewer','notifications.read')
)
insert into public.role_permissions(role_id, permission_id)
select r.id, p.id
from default_grants g
join public.roles r on r.code = g.role_code
join public.permissions p on p.code = g.permission_code
on conflict (role_id, permission_id) do nothing;

-- Fail the migration rather than silently shipping an incomplete permission catalogue.
do $$
begin
  if exists (
    select 1
    from public.roles r
    join public.role_permissions rp on rp.role_id = r.id
    join public.permissions p on p.id = rp.permission_id
    where r.code in ('admin','manager','employee','viewer')
      and p.code in ('finance.read','finances.read','finance.manage','hr.manage',
                     'subscription.read','sales.manage','inventory.manage')
  ) then
    raise exception 'legacy_sensitive_role_grant_remains';
  end if;
  if not exists (
    select 1 from public.roles r
    join public.role_permissions rp on rp.role_id=r.id
    join public.permissions p on p.id=rp.permission_id
    where r.code='employee' and p.code='sales.update'
  ) then
    raise exception 'employee_sales_update_default_missing';
  end if;
end;
$$;

commit;
