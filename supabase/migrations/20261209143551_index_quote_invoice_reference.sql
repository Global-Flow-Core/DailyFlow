
create index quotes_converted_invoice_idx
  on public.quotes(organization_id,converted_invoice_id)
  where converted_invoice_id is not null;

