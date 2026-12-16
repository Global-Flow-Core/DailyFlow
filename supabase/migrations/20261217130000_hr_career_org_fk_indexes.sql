create index if not exists employee_reviews_org_fk_idx on public.employee_reviews(organization_id);
create index if not exists employee_review_disputes_org_fk_idx on public.employee_review_disputes(organization_id);
