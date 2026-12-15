-- DailyFlow Phase 3: audited budget target adjustments.
create table public.budget_audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null,
  budget_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  previous_values jsonb not null,
  new_values jsonb not null,
  created_at timestamptz not null default now(),
  constraint budget_audit_location_fk foreign key (organization_id,location_id)
    references public.locations(organization_id,id) on delete restrict,
  constraint budget_audit_budget_fk foreign key (organization_id,budget_id)
    references public.budgets(organization_id,id) on delete restrict
);
create index budget_audit_budget_created_idx
  on public.budget_audit_events(organization_id,location_id,budget_id,created_at desc);
alter table public.budget_audit_events enable row level security;
create policy budget_audit_select on public.budget_audit_events
  for select to authenticated
  using (private.has_permission(organization_id,'finance.read')
    and private.can_access_location(location_id));
revoke all on public.budget_audit_events from public,anon,authenticated;
grant select on public.budget_audit_events to authenticated;

create or replace function public.update_budget_target(
  p_organization_id uuid,
  p_location_id uuid,
  p_budget_id uuid,
  p_amount_minor bigint,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_budget public.budgets%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if not private.has_permission(p_organization_id,'finance.manage')
     or not private.can_access_location(p_location_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0
     or (p_notes is not null and length(trim(p_notes)) > 500) then
    raise exception 'invalid_budget' using errcode='22023';
  end if;

  select * into v_budget
  from public.budgets b
  where b.id=p_budget_id
    and b.organization_id=p_organization_id
    and b.location_id=p_location_id
  for update;

  if not found or v_budget.status <> 'active' then
    raise exception 'budget_not_active' using errcode='22023';
  end if;

  update public.budgets
  set amount_minor=p_amount_minor,
      notes=nullif(trim(coalesce(p_notes,'')),''),
      updated_at=now()
  where id=p_budget_id
    and organization_id=p_organization_id
    and location_id=p_location_id;

  insert into public.budget_audit_events(
    organization_id,location_id,budget_id,actor_id,previous_values,new_values
  ) values (
    p_organization_id,p_location_id,p_budget_id,(select auth.uid()),
    jsonb_build_object('amount_minor',v_budget.amount_minor,'notes',v_budget.notes),
    jsonb_build_object('amount_minor',p_amount_minor,'notes',nullif(trim(coalesce(p_notes,'')),''))
  );
end;
$function$;
revoke all on function public.update_budget_target(uuid,uuid,uuid,bigint,text) from public,anon;
grant execute on function public.update_budget_target(uuid,uuid,uuid,bigint,text) to authenticated,service_role;
comment on function public.update_budget_target(uuid,uuid,uuid,bigint,text) is
  'Adjusts only the target amount and notes of an active budget, preserving category and period and recording before/after audit values.';
