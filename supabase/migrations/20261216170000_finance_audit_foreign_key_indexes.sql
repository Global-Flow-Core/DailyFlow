-- Cover frequently checked foreign-key columns in Phase 3 audit ledgers.
create index if not exists budget_audit_budget_fk_idx
  on public.budget_audit_events(organization_id,budget_id);
create index if not exists budget_audit_actor_id_idx
  on public.budget_audit_events(actor_id);
create index if not exists invoice_audit_actor_id_idx
  on public.invoice_audit_events(actor_id);
create index if not exists invoice_credit_notes_created_by_idx
  on public.invoice_credit_notes(created_by);
create index if not exists invoice_refunds_created_by_idx
  on public.invoice_refunds(created_by);
create index if not exists invoice_refunds_credit_note_fk_idx
  on public.invoice_refunds(organization_id,location_id,invoice_id,credit_note_id);
