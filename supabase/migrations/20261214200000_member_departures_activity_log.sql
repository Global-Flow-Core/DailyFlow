-- DailyFlow: employee departures and an append-only organization activity journal.
alter table public.organization_members
  drop constraint if exists organization_members_status_check;
alter table public.organization_members
  add constraint organization_members_status_check
  check (status in ('invited','active','suspended','terminated'));

alter table public.organization_members
  add column if not exists departure_reason text,
  add column if not exists departure_date date,
  add column if not exists departure_notes text,
  add column if not exists departed_at timestamptz,
  add column if not exists departed_by uuid references auth.users(id) on delete set null;

alter table public.organization_members
  add constraint organization_members_departure_reason_check
  check (departure_reason is null or departure_reason in ('dismissal','resignation','contract_end','mutual_agreement','retirement','other'));
alter table public.organization_members
  add constraint organization_members_departure_fields_check
  check (
    (status = 'terminated' and departure_reason is not null and departure_date is not null and departed_at is not null)
    or
    (status <> 'terminated' and departure_reason is null and departure_date is null and departed_at is null and departed_by is null)
  );
create index if not exists organization_members_departed_idx
  on public.organization_members(organization_id, departure_date desc)
  where status = 'terminated';

alter table public.employees
  add column if not exists departure_reason text,
  add column if not exists departure_date date,
  add column if not exists departure_notes text,
  add column if not exists departed_at timestamptz,
  add column if not exists departed_by uuid references auth.users(id) on delete set null;
alter table public.employees
  add constraint employees_departure_reason_check
  check (departure_reason is null or departure_reason in ('dismissal','resignation','contract_end','mutual_agreement','retirement','other'));
alter table public.employees
  add constraint employees_departure_fields_check
  check (
    (status = 'terminated' and departure_reason is not null and departure_date is not null and departed_at is not null)
    or
    (status <> 'terminated' and departure_reason is null and departure_date is null and departed_at is null and departed_by is null)
  );

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (length(event_type) between 1 and 100),
  entity_type text not null check (length(entity_type) between 1 and 80),
  entity_id uuid,
  summary text not null check (length(summary) between 1 and 240),
  visibility text not null check (visibility in ('management','finance','sales','inventory','hr')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint activity_events_location_same_org_fk
    foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete set null
);
create index activity_events_org_created_idx
  on public.activity_events(organization_id,created_at desc);
create index activity_events_org_visibility_created_idx
  on public.activity_events(organization_id,visibility,created_at desc);
create index activity_events_org_location_created_idx
  on public.activity_events(organization_id,location_id,created_at desc);

alter table public.activity_events enable row level security;
revoke all on public.activity_events from public,anon,authenticated;
grant select on public.activity_events to authenticated;
create policy activity_events_select_authorized
on public.activity_events for select to authenticated
using (
  (location_id is null or private.can_access_location(location_id))
  and (
    (visibility = 'management' and private.has_permission(organization_id,'members.manage'))
    or (visibility = 'finance' and private.has_permission(organization_id,'finance.read'))
    or (visibility = 'sales' and private.has_permission(organization_id,'sales.read'))
    or (visibility = 'inventory' and private.has_permission(organization_id,'inventory.read'))
    or (visibility = 'hr' and private.has_permission(organization_id,'hr.read'))
  )
);

create or replace function private.capture_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row jsonb;
  v_org_id uuid;
  v_location_id uuid;
  v_actor_id uuid;
  v_entity_id uuid;
  v_visibility text;
  v_summary text;
  v_details jsonb;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_org_id := nullif(v_row->>'organization_id','')::uuid;
  v_location_id := nullif(v_row->>'location_id','')::uuid;
  v_actor_id := coalesce((select auth.uid()), nullif(v_row->>'created_by','')::uuid);
  v_entity_id := coalesce(
    nullif(v_row->>'id','')::uuid,
    nullif(v_row->>'member_id','')::uuid,
    nullif(v_row->>'employee_id','')::uuid
  );

  v_visibility := case tg_table_name
    when 'expenses' then 'finance'
    when 'other_revenues' then 'finance'
    when 'invoices' then 'finance'
    when 'sales' then 'sales'
    when 'inventory_movements' then 'inventory'
    when 'products' then 'inventory'
    when 'employees' then 'hr'
    else 'management'
  end;

  v_summary := case
    when tg_table_name = 'expenses' and tg_op = 'INSERT' then 'Dépense enregistrée'
    when tg_table_name = 'expenses' and tg_op = 'UPDATE' then 'Dépense modifiée'
    when tg_table_name = 'expenses' then 'Dépense supprimée'
    when tg_table_name = 'other_revenues' and tg_op = 'INSERT' then 'Autre revenu enregistré'
    when tg_table_name = 'other_revenues' and tg_op = 'UPDATE' then 'Autre revenu modifié'
    when tg_table_name = 'other_revenues' then 'Autre revenu supprimé'
    when tg_table_name = 'sales' and tg_op = 'INSERT' then 'Vente créée'
    when tg_table_name = 'sales' and tg_op = 'UPDATE' then 'Vente mise à jour'
    when tg_table_name = 'sales' then 'Vente supprimée'
    when tg_table_name = 'inventory_movements' then 'Mouvement de stock enregistré'
    when tg_table_name = 'invoices' and tg_op = 'INSERT' then 'Facture créée'
    when tg_table_name = 'invoices' and tg_op = 'UPDATE' then 'Facture modifiée'
    when tg_table_name = 'invoices' then 'Facture supprimée'
    when tg_table_name = 'products' and tg_op = 'INSERT' then 'Produit créé'
    when tg_table_name = 'products' and tg_op = 'UPDATE' then 'Produit modifié'
    when tg_table_name = 'products' then 'Produit supprimé'
    when tg_table_name = 'employees' and tg_op = 'INSERT' then 'Fiche employé créée'
    when tg_table_name = 'employees' and tg_op = 'UPDATE' then 'Fiche employé modifiée'
    when tg_table_name = 'employees' then 'Fiche employé supprimée'
    when tg_table_name = 'organization_members' and tg_op = 'INSERT' then 'Membre ajouté à l’entreprise'
    when tg_table_name = 'organization_members' and tg_op = 'UPDATE' and v_row->>'status' = 'terminated' then 'Départ d’un membre enregistré'
    when tg_table_name = 'organization_members' and tg_op = 'UPDATE' then 'Accès d’un membre modifié'
    when tg_table_name = 'organization_members' then 'Membre supprimé'
    when tg_table_name = 'invitations' and tg_op = 'INSERT' then 'Invitation créée'
    when tg_table_name = 'invitations' and tg_op = 'UPDATE' then 'Invitation mise à jour'
    else 'Action enregistrée'
  end;

  v_details := jsonb_strip_nulls(jsonb_build_object(
    'status', v_row->>'status',
    'number', coalesce(v_row->>'sale_number',v_row->>'invoice_number',v_row->>'employee_number'),
    'category', v_row->>'category',
    'description', v_row->>'description',
    'vendor', v_row->>'vendor',
    'amount_minor', coalesce(v_row->>'amount_minor',v_row->>'total_minor'),
    'currency', v_row->>'currency',
    'payment_method', v_row->>'payment_method',
    'movement_type', v_row->>'movement_type',
    'quantity_delta', v_row->>'quantity_delta',
    'reference_type', v_row->>'reference_type',
    'departure_reason', v_row->>'departure_reason',
    'departure_date', v_row->>'departure_date',
    'role_id', v_row->>'role_id'
  ));

  if v_org_id is not null then
    insert into public.activity_events(
      organization_id,location_id,actor_id,event_type,entity_type,entity_id,summary,visibility,details
    ) values (
      v_org_id,v_location_id,v_actor_id,
      lower(tg_table_name || '.' || tg_op),tg_table_name,v_entity_id,
      v_summary,v_visibility,v_details
    );
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

revoke all on function private.capture_activity_event() from public,anon,authenticated;

drop trigger if exists activity_capture_expenses on public.expenses;
create trigger activity_capture_expenses after insert or update or delete on public.expenses
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_other_revenues on public.other_revenues;
create trigger activity_capture_other_revenues after insert or update or delete on public.other_revenues
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_sales on public.sales;
create trigger activity_capture_sales after insert or update or delete on public.sales
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_inventory_movements on public.inventory_movements;
create trigger activity_capture_inventory_movements after insert on public.inventory_movements
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_invoices on public.invoices;
create trigger activity_capture_invoices after insert or update or delete on public.invoices
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_products on public.products;
create trigger activity_capture_products after insert or update or delete on public.products
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_members on public.organization_members;
create trigger activity_capture_members after insert or update or delete on public.organization_members
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_invitations on public.invitations;
create trigger activity_capture_invitations after insert or update or delete on public.invitations
for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_employees on public.employees;
create trigger activity_capture_employees after insert or update or delete on public.employees
for each row execute function private.capture_activity_event();

create or replace function public.terminate_organization_member(
  p_organization_id uuid,
  p_member_id uuid,
  p_reason text,
  p_departure_date date,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role_code text;
  v_member public.organization_members%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'members.manage') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_reason is null or p_reason not in ('dismissal','resignation','contract_end','mutual_agreement','retirement','other')
     or p_departure_date is null or p_departure_date > current_date + 1
     or (p_notes is not null and length(trim(p_notes)) > 1000) then
    raise exception 'invalid_departure' using errcode='22023';
  end if;

  select m.* into v_member
  from public.organization_members m
  where m.id=p_member_id and m.organization_id=p_organization_id
  for update;
  if not found or v_member.status <> 'active' then
    raise exception 'member_not_active' using errcode='P0002';
  end if;

  select r.code into v_role_code from public.roles r where r.id=v_member.role_id;
  if v_role_code = 'owner' or (v_role_code = 'admin' and not private.is_org_owner(p_organization_id)) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if v_member.user_id = (select auth.uid()) then
    raise exception 'self_termination_not_allowed' using errcode='42501';
  end if;

  update public.organization_members
  set status='terminated',
      departure_reason=p_reason,
      departure_date=p_departure_date,
      departure_notes=nullif(trim(coalesce(p_notes,'')),''),
      departed_at=now(),
      departed_by=(select auth.uid()),
      updated_at=now()
  where id=p_member_id and organization_id=p_organization_id;
end;
$function$;

create or replace function public.terminate_employee(
  p_organization_id uuid,
  p_employee_id uuid,
  p_reason text,
  p_departure_date date,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'hr.manage') then raise exception 'forbidden' using errcode='42501'; end if;
  if p_reason is null or p_reason not in ('dismissal','resignation','contract_end','mutual_agreement','retirement','other')
     or p_departure_date is null or p_departure_date > current_date + 1
     or (p_notes is not null and length(trim(p_notes)) > 1000) then
    raise exception 'invalid_departure' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.employees e
    where e.id=p_employee_id and e.organization_id=p_organization_id and e.status <> 'terminated'
  ) then raise exception 'employee_not_active' using errcode='P0002'; end if;
  if not exists (
    select 1 from public.employee_locations el
    where el.employee_id=p_employee_id and el.organization_id=p_organization_id
      and private.can_access_location(el.location_id)
  ) or exists (
    select 1 from public.employee_locations el
    where el.employee_id=p_employee_id and el.organization_id=p_organization_id
      and not private.can_access_location(el.location_id)
  ) then raise exception 'forbidden' using errcode='42501'; end if;
  update public.employees
  set status='terminated',departure_reason=p_reason,departure_date=p_departure_date,
      departure_notes=nullif(trim(coalesce(p_notes,'')),''),
      departed_at=now(),departed_by=(select auth.uid()),updated_at=now()
  where id=p_employee_id and organization_id=p_organization_id;
end;
$function$;

create or replace function public.update_employee_status(p_organization_id uuid,p_employee_id uuid,p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'hr.manage') then raise exception 'forbidden' using errcode='42501'; end if;
  if p_status is null or p_status not in ('active','on_leave','suspended') then
    raise exception 'invalid_employee_status' using errcode='22023';
  end if;
  if not exists (select 1 from public.employees e where e.id=p_employee_id and e.organization_id=p_organization_id) then
    raise exception 'employee_not_found' using errcode='P0002';
  end if;
  if not exists (
    select 1 from public.employee_locations el where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id and private.can_access_location(el.location_id)
  ) or exists (
    select 1 from public.employee_locations el where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id and not private.can_access_location(el.location_id)
  ) then raise exception 'forbidden' using errcode='42501'; end if;
  update public.employees set status=p_status,departure_reason=null,departure_date=null,
    departure_notes=null,departed_at=null,departed_by=null,updated_at=now()
  where id=p_employee_id and organization_id=p_organization_id;
end;
$function$;

revoke all on function public.terminate_organization_member(uuid,uuid,text,date,text) from public,anon;
grant execute on function public.terminate_organization_member(uuid,uuid,text,date,text) to authenticated;
revoke all on function public.terminate_employee(uuid,uuid,text,date,text) from public,anon;
grant execute on function public.terminate_employee(uuid,uuid,text,date,text) to authenticated;
revoke all on function public.update_employee_status(uuid,uuid,text) from public,anon;
grant execute on function public.update_employee_status(uuid,uuid,text) to authenticated;
