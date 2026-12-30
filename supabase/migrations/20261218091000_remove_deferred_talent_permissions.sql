-- Remove obsolete career/recruitment permissions from role customization.
-- The related data and tables remain dormant for a future standalone product.
delete from public.role_permissions
where permission_id in (
  select id from public.permissions
  where code in ('career.read','career.manage','career.employer.read','recruitment.read','recruitment.manage')
);

delete from public.organization_role_permissions
where permission_id in (
  select id from public.permissions
  where code in ('career.read','career.manage','career.employer.read','recruitment.read','recruitment.manage')
);

delete from public.permissions
where code in ('career.read','career.manage','career.employer.read','recruitment.read','recruitment.manage');
