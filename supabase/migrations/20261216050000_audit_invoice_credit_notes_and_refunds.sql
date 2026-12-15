-- Append immutable audit events whenever an invoice credit note or refund is recorded.
alter table public.invoice_audit_events drop constraint invoice_audit_events_action_check;
alter table public.invoice_audit_events add constraint invoice_audit_events_action_check
  check (action in ('cancelled','credit_note_issued','refund_recorded'));

create or replace function private.capture_invoice_adjustment_audit()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_credited bigint;
  v_refunded bigint;
  v_action text;
  v_old jsonb;
  v_new jsonb;
begin
  select * into v_invoice from public.invoices i
  where i.id=new.invoice_id and i.organization_id=new.organization_id and i.location_id=new.location_id;
  if not found then raise exception 'invoice_not_found_for_audit'; end if;
  select coalesce(sum(c.amount_minor),0) into v_credited from public.invoice_credit_notes c
  where c.organization_id=new.organization_id and c.location_id=new.location_id and c.invoice_id=new.invoice_id;
  select coalesce(sum(r.amount_minor),0) into v_refunded from public.invoice_refunds r
  where r.organization_id=new.organization_id and r.location_id=new.location_id and r.invoice_id=new.invoice_id;

  if tg_table_name='invoice_credit_notes' then
    v_action:='credit_note_issued';
    v_old:=jsonb_build_object('credited_minor',v_credited-new.amount_minor,'refunded_minor',v_refunded,'invoice_total_minor',v_invoice.total_minor);
    v_new:=jsonb_build_object('credited_minor',v_credited,'refunded_minor',v_refunded,'invoice_total_minor',v_invoice.total_minor,
      'credit_note_number',new.credit_note_number,'amount_minor',new.amount_minor,'reason',new.reason);
  else
    v_action:='refund_recorded';
    v_old:=jsonb_build_object('credited_minor',v_credited,'refunded_minor',v_refunded-new.amount_minor,'net_paid_minor',v_invoice.paid_minor-(v_refunded-new.amount_minor));
    v_new:=jsonb_build_object('credited_minor',v_credited,'refunded_minor',v_refunded,'net_paid_minor',v_invoice.paid_minor-v_refunded,
      'amount_minor',new.amount_minor,'credit_note_id',new.credit_note_id,'payment_method',new.payment_method,'reference',new.reference);
  end if;
  insert into public.invoice_audit_events(organization_id,location_id,invoice_id,actor_id,action,previous_values,new_values)
  values(new.organization_id,new.location_id,new.invoice_id,new.created_by,v_action,v_old,v_new);
  return new;
end;
$function$;
revoke all on function private.capture_invoice_adjustment_audit() from public,anon,authenticated;

create trigger invoice_credit_note_audit_after_insert
after insert on public.invoice_credit_notes
for each row execute function private.capture_invoice_adjustment_audit();

create trigger invoice_refund_audit_after_insert
after insert on public.invoice_refunds
for each row execute function private.capture_invoice_adjustment_audit();
