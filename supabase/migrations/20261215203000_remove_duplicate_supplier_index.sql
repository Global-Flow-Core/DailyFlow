-- The suppliers table already has the equivalent composite unique constraint.
drop index if exists public.suppliers_organization_id_id_uidx;
