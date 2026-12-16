-- Move invoice creation and quote conversion privileged bodies out of the exposed API schema.
alter function public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text) set schema private;
alter function private.create_invoice(uuid,uuid,uuid,date,date,jsonb,text) rename to create_invoice_internal;
revoke all on function private.create_invoice_internal(uuid,uuid,uuid,date,date,jsonb,text) from public,anon;
grant execute on function private.create_invoice_internal(uuid,uuid,uuid,date,date,jsonb,text) to authenticated,service_role;

create function public.create_invoice(
  p_organization_id uuid,p_location_id uuid,p_customer_id uuid,
  p_issue_date date,p_due_date date,p_items jsonb,p_notes text default null
)
returns table(invoice_id uuid,invoice_number text,total_minor bigint)
language sql security invoker set search_path=''
as $function$
  select * from private.create_invoice_internal(
    p_organization_id,p_location_id,p_customer_id,p_issue_date,p_due_date,p_items,p_notes
  );
$function$;
revoke all on function public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text) from public,anon;
grant execute on function public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text) to authenticated,service_role;

alter function public.convert_quote_to_invoice(uuid,uuid,uuid,date) set schema private;
alter function private.convert_quote_to_invoice(uuid,uuid,uuid,date) rename to convert_quote_to_invoice_internal;
revoke all on function private.convert_quote_to_invoice_internal(uuid,uuid,uuid,date) from public,anon;
grant execute on function private.convert_quote_to_invoice_internal(uuid,uuid,uuid,date) to authenticated,service_role;

create function public.convert_quote_to_invoice(
  p_organization_id uuid,p_location_id uuid,p_quote_id uuid,p_due_date date
)
returns table(invoice_id uuid,invoice_number text)
language sql security invoker set search_path=''
as $function$
  select * from private.convert_quote_to_invoice_internal(
    p_organization_id,p_location_id,p_quote_id,p_due_date
  );
$function$;
revoke all on function public.convert_quote_to_invoice(uuid,uuid,uuid,date) from public,anon;
grant execute on function public.convert_quote_to_invoice(uuid,uuid,uuid,date) to authenticated,service_role;

comment on function public.create_invoice(uuid,uuid,uuid,date,date,jsonb,text) is
  'SECURITY INVOKER API wrapper; private helper validates finance.manage, location access and invoice lines.';
comment on function public.convert_quote_to_invoice(uuid,uuid,uuid,date) is
  'SECURITY INVOKER API wrapper; private helper validates finance.manage, location access and quote lifecycle.';
