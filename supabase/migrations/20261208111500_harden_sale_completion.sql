-- Phase 2F hardening: prevent direct status updates from bypassing the sale RPC.
-- The trigger runs as the caller. Only the SECURITY DEFINER completion RPC (owned by postgres)
-- may transition a draft to completed; every line is rechecked against the live product catalogue.

create or replace function private.validate_sale_completion()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_total_minor bigint;
begin
  if old.status = 'draft' and new.status = 'completed' then
    if current_user <> 'postgres' then
      raise exception 'sale_completion_must_use_secure_rpc' using errcode = '42501';
    end if;

    if not exists (
      select 1
        from public.sale_items si
       where si.sale_id = new.id
         and si.organization_id = new.organization_id
         and si.location_id = new.location_id
    ) then
      raise exception 'empty_sale' using errcode = '22023';
    end if;

    if exists (
      select 1
        from public.sale_items si
        left join public.products p
          on p.id = si.product_id
         and p.organization_id = si.organization_id
       where si.sale_id = new.id
         and si.organization_id = new.organization_id
         and si.location_id = new.location_id
         and (
           si.product_id is null
           or p.id is null
           or p.is_active is not true
           or si.unit_price_minor <> p.price_minor
           or si.discount_minor <> 0
           or si.tax_minor <> 0
           or si.line_total_minor <> round(si.quantity * si.unit_price_minor)::bigint
         )
    ) then
      raise exception 'sale_line_price_or_product_invalid' using errcode = '22023';
    end if;

    select coalesce(sum(si.line_total_minor), 0)::bigint
      into v_total_minor
      from public.sale_items si
     where si.sale_id = new.id
       and si.organization_id = new.organization_id
       and si.location_id = new.location_id;

    if new.subtotal_minor <> v_total_minor
       or new.discount_minor <> 0
       or new.tax_minor <> 0
       or new.total_minor <> v_total_minor then
      raise exception 'sale_totals_invalid' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists sales_validate_completion on public.sales;

create trigger sales_validate_completion
before update of status on public.sales
for each row
when (old.status = 'draft' and new.status = 'completed')
execute function private.validate_sale_completion();

comment on function private.validate_sale_completion() is
  'Empêche les validations directes et vérifie les prix du catalogue avant la clôture d’une vente.';
