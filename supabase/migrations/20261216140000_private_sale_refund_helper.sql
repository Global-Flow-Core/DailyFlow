alter function public.refund_completed_sale(uuid,uuid,uuid,text,text,text) set schema private;
alter function private.refund_completed_sale(uuid,uuid,uuid,text,text,text) rename to refund_completed_sale_internal;
revoke all on function private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text) from public,anon;
grant execute on function private.refund_completed_sale_internal(uuid,uuid,uuid,text,text,text) to authenticated,service_role;

create function public.refund_completed_sale(
  p_organization_id uuid,p_location_id uuid,p_sale_id uuid,p_refund_method text,
  p_refund_reference text default null,p_notes text default null
)
returns table(return_id uuid,return_number text,refund_amount_minor bigint)
language sql security invoker set search_path=''
as $function$
  select * from private.refund_completed_sale_internal(
    p_organization_id,p_location_id,p_sale_id,p_refund_method,p_refund_reference,p_notes
  );
$function$;
revoke all on function public.refund_completed_sale(uuid,uuid,uuid,text,text,text) from public,anon;
grant execute on function public.refund_completed_sale(uuid,uuid,uuid,text,text,text) to authenticated,service_role;
comment on function public.refund_completed_sale(uuid,uuid,uuid,text,text,text) is
  'SECURITY INVOKER API wrapper; private helper enforces sales.update, finances.read, establishment access and atomic stock/payment reversal.';
