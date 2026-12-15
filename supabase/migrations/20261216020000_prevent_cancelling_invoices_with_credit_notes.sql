-- A document with a credit note must remain in the accounting trail and cannot be cancelled.
create or replace function public.cancel_unpaid_invoice(
  p_organization_id uuid,p_location_id uuid,p_invoice_id uuid
)
returns table(result_invoice_id uuid,result_status text)
language plpgsql security definer set search_path=''
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_previous jsonb;
  v_next jsonb;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'finance.manage') or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  select * into v_invoice from public.invoices i
  where i.id=p_invoice_id and i.organization_id=p_organization_id and i.location_id=p_location_id
  for update;
  if not found or v_invoice.status<>'sent' or v_invoice.paid_minor<>0
     or exists(select 1 from public.invoice_credit_notes c
       where c.organization_id=p_organization_id and c.location_id=p_location_id and c.invoice_id=p_invoice_id) then
    raise exception 'invoice_not_cancellable' using errcode='22023';
  end if;
  v_previous:=jsonb_build_object('status',v_invoice.status,'paid_minor',v_invoice.paid_minor,'total_minor',v_invoice.total_minor,'invoice_number',v_invoice.invoice_number);
  update public.invoices set status='cancelled',updated_at=now()
  where id=p_invoice_id and organization_id=p_organization_id and location_id=p_location_id;
  v_next:=jsonb_build_object('status','cancelled','paid_minor',v_invoice.paid_minor,'total_minor',v_invoice.total_minor,'invoice_number',v_invoice.invoice_number);
  insert into public.invoice_audit_events(organization_id,location_id,invoice_id,actor_id,action,previous_values,new_values)
  values(p_organization_id,p_location_id,p_invoice_id,(select auth.uid()),'cancelled',v_previous,v_next);
  return query select p_invoice_id,'cancelled'::text;
end;
$function$;
revoke all on function public.cancel_unpaid_invoice(uuid,uuid,uuid) from public,anon;
grant execute on function public.cancel_unpaid_invoice(uuid,uuid,uuid) to authenticated,service_role;
