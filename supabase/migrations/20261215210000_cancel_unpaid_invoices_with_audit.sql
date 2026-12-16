-- Phase 3: controlled cancellation for unpaid invoices with immutable audit history.
create table public.invoice_audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  invoice_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('cancelled')),
  previous_values jsonb not null,
  new_values jsonb not null,
  created_at timestamptz not null default now(),
  constraint invoice_audit_location_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict,
  constraint invoice_audit_invoice_fk foreign key (organization_id,location_id,invoice_id)
    references public.invoices(organization_id,location_id,id) on delete restrict
);
create index invoice_audit_invoice_created_idx
  on public.invoice_audit_events(organization_id,location_id,invoice_id,created_at desc);
alter table public.invoice_audit_events enable row level security;
create policy invoice_audit_select on public.invoice_audit_events for select to authenticated
  using (private.has_permission(organization_id,'finance.read') and private.can_access_location(location_id));
revoke all on public.invoice_audit_events from public,anon,authenticated;
grant select on public.invoice_audit_events to authenticated;

create or replace function public.cancel_unpaid_invoice(
  p_organization_id uuid,
  p_location_id uuid,
  p_invoice_id uuid
)
returns table(result_invoice_id uuid, result_status text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_previous jsonb;
  v_next jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  select * into v_invoice
  from public.invoices i
  where i.id=p_invoice_id
    and i.organization_id=p_organization_id
    and i.location_id=p_location_id
  for update;

  if not found or v_invoice.status <> 'sent' or v_invoice.paid_minor <> 0 then
    raise exception 'invoice_not_cancellable' using errcode='22023';
  end if;

  v_previous := jsonb_build_object(
    'status',v_invoice.status,
    'paid_minor',v_invoice.paid_minor,
    'total_minor',v_invoice.total_minor,
    'invoice_number',v_invoice.invoice_number
  );
  update public.invoices
  set status='cancelled',updated_at=now()
  where id=p_invoice_id
    and organization_id=p_organization_id
    and location_id=p_location_id;
  v_next := jsonb_build_object(
    'status','cancelled',
    'paid_minor',v_invoice.paid_minor,
    'total_minor',v_invoice.total_minor,
    'invoice_number',v_invoice.invoice_number
  );

  insert into public.invoice_audit_events(
    organization_id,location_id,invoice_id,actor_id,action,previous_values,new_values
  ) values (
    p_organization_id,p_location_id,p_invoice_id,(select auth.uid()),
    'cancelled',v_previous,v_next
  );

  return query select p_invoice_id,'cancelled'::text;
end;
$function$;

revoke all on function public.cancel_unpaid_invoice(uuid,uuid,uuid) from public,anon;
grant execute on function public.cancel_unpaid_invoice(uuid,uuid,uuid) to authenticated,service_role;
