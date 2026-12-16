-- Keep privileged invoice mutations in the private schema; expose invoker wrappers only.
alter function public.create_invoice_credit_note(uuid,uuid,uuid,bigint,text,date) set schema private;
alter function private.create_invoice_credit_note(uuid,uuid,uuid,bigint,text,date) rename to create_invoice_credit_note_internal;
alter function public.record_invoice_refund(uuid,uuid,uuid,uuid,bigint,text,text,date) set schema private;
alter function private.record_invoice_refund(uuid,uuid,uuid,uuid,bigint,text,text,date) rename to record_invoice_refund_internal;
alter function public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date) set schema private;
alter function private.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date) rename to record_invoice_payment_internal;
alter function public.cancel_unpaid_invoice(uuid,uuid,uuid) set schema private;
alter function private.cancel_unpaid_invoice(uuid,uuid,uuid) rename to cancel_unpaid_invoice_internal;

create or replace function public.create_invoice_credit_note(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid,p_amount_minor bigint,p_reason text,p_issued_on date default current_date
)
returns table(credit_note_id uuid,credit_note_number text,amount_minor bigint)
language sql security invoker set search_path=''
as $function$ select * from private.create_invoice_credit_note_internal(p_organization_id,p_location_id,p_invoice_id,p_amount_minor,p_reason,p_issued_on); $function$;

create or replace function public.record_invoice_refund(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid,p_credit_note_id uuid,p_amount_minor bigint,
  p_payment_method text,p_reference text default null,p_refunded_at date default current_date
)
returns table(refund_id uuid,refunded_minor bigint)
language sql security invoker set search_path=''
as $function$ select * from private.record_invoice_refund_internal(p_organization_id,p_location_id,p_invoice_id,p_credit_note_id,p_amount_minor,p_payment_method,p_reference,p_refunded_at); $function$;

create or replace function public.record_invoice_payment(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid,p_amount_minor bigint,
  p_currency text,p_payment_method text,p_reference text default null,p_received_at date default current_date
)
returns table(invoice_id uuid,paid_minor bigint,invoice_status text)
language sql security invoker set search_path=''
as $function$ select * from private.record_invoice_payment_internal(p_organization_id,p_location_id,p_invoice_id,p_amount_minor,p_currency,p_payment_method,p_reference,p_received_at); $function$;

create or replace function public.cancel_unpaid_invoice(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid
)
returns table(result_invoice_id uuid,result_status text)
language sql security invoker set search_path=''
as $function$ select * from private.cancel_unpaid_invoice_internal(p_organization_id,p_location_id,p_invoice_id); $function$;

revoke all on function public.create_invoice_credit_note(uuid,uuid,uuid,bigint,text,date) from public,anon;
revoke all on function public.record_invoice_refund(uuid,uuid,uuid,uuid,bigint,text,text,date) from public,anon;
revoke all on function public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date) from public,anon;
revoke all on function public.cancel_unpaid_invoice(uuid,uuid,uuid) from public,anon;
grant execute on function public.create_invoice_credit_note(uuid,uuid,uuid,bigint,text,date) to authenticated,service_role;
grant execute on function public.record_invoice_refund(uuid,uuid,uuid,uuid,bigint,text,text,date) to authenticated,service_role;
grant execute on function public.record_invoice_payment(uuid,uuid,uuid,bigint,text,text,text,date) to authenticated,service_role;
grant execute on function public.cancel_unpaid_invoice(uuid,uuid,uuid) to authenticated,service_role;

revoke all on function private.create_invoice_credit_note_internal(uuid,uuid,uuid,bigint,text,date) from public,anon;
revoke all on function private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date) from public,anon;
revoke all on function private.record_invoice_payment_internal(uuid,uuid,uuid,bigint,text,text,text,date) from public,anon;
revoke all on function private.cancel_unpaid_invoice_internal(uuid,uuid,uuid) from public,anon;
grant execute on function private.create_invoice_credit_note_internal(uuid,uuid,uuid,bigint,text,date) to authenticated,service_role;
grant execute on function private.record_invoice_refund_internal(uuid,uuid,uuid,uuid,bigint,text,text,date) to authenticated,service_role;
grant execute on function private.record_invoice_payment_internal(uuid,uuid,uuid,bigint,text,text,text,date) to authenticated,service_role;
grant execute on function private.cancel_unpaid_invoice_internal(uuid,uuid,uuid) to authenticated,service_role;
