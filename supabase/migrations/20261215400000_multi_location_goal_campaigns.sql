-- Company-wide goal campaigns with one target per selected establishment.
begin;

create table public.goal_campaigns(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 title text not null check(length(trim(title)) between 2 and 120),
 description text,
 goal_type text not null check(goal_type in ('manual','sales_count','sales_revenue','expense_limit','stock_quantity')),
 target_value numeric not null check(target_value>0),
 unit_label text not null check(length(trim(unit_label)) between 1 and 24),
 starts_on date not null,
 due_on date not null,
 product_id uuid references public.products(id),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 check(due_on>=starts_on),
 check((goal_type='stock_quantity')=(product_id is not null))
);

create table public.goal_campaign_locations(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 campaign_id uuid not null references public.goal_campaigns(id) on delete cascade,
 location_id uuid not null,
 goal_id uuid not null references public.goals(id) on delete cascade,
 created_at timestamptz not null default now(),
 constraint goal_campaign_location_unique unique(campaign_id,location_id),
 constraint goal_campaign_goal_unique unique(goal_id),
 constraint goal_campaign_location_fk foreign key(organization_id,location_id)
  references public.locations(organization_id,id) on delete cascade
);

create index goal_campaigns_org_created_idx on public.goal_campaigns(organization_id,created_at desc);
create index goal_campaign_locations_org_location_idx on public.goal_campaign_locations(organization_id,location_id);
create index goal_campaign_locations_campaign_idx on public.goal_campaign_locations(campaign_id);

alter table public.goal_campaigns enable row level security;
alter table public.goal_campaign_locations enable row level security;

create policy goal_campaigns_read_authorized on public.goal_campaigns
 for select to authenticated using(
  private.has_permission(organization_id,'goals.read')
  and exists(
   select 1 from public.goal_campaign_locations gl
   join public.goals g on g.id=gl.goal_id and g.organization_id=gl.organization_id and g.location_id=gl.location_id
   where gl.campaign_id=goal_campaigns.id
    and private.can_access_location(gl.location_id)
    and (
     g.goal_type='manual'
     or (g.goal_type='sales_count' and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='sales_revenue' and private.has_permission(g.organization_id,'finance.read') and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='expense_limit' and private.has_permission(g.organization_id,'finance.read'))
     or (g.goal_type='stock_quantity' and private.has_permission(g.organization_id,'stock.read'))
    )
  )
 );

create policy goal_campaign_locations_read_authorized on public.goal_campaign_locations
 for select to authenticated using(
  private.has_permission(organization_id,'goals.read')
  and private.can_access_location(location_id)
  and exists(
   select 1 from public.goals g where g.id=goal_campaign_locations.goal_id
    and g.organization_id=goal_campaign_locations.organization_id
    and g.location_id=goal_campaign_locations.location_id
    and (
     g.goal_type='manual'
     or (g.goal_type='sales_count' and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='sales_revenue' and private.has_permission(g.organization_id,'finance.read') and private.has_permission(g.organization_id,'sales.read'))
     or (g.goal_type='expense_limit' and private.has_permission(g.organization_id,'finance.read'))
     or (g.goal_type='stock_quantity' and private.has_permission(g.organization_id,'stock.read'))
    )
  )
 );

revoke all on public.goal_campaigns,public.goal_campaign_locations from public,anon,authenticated;
grant select on public.goal_campaigns,public.goal_campaign_locations to authenticated;

create or replace function public.create_goal_campaign(
 p_organization_id uuid,p_title text,p_description text,p_goal_type text,
 p_target_value numeric,p_unit_label text,p_starts_on date,p_due_on date,
 p_location_ids uuid[],p_product_id uuid default null
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare
 v_campaign_id uuid;
 v_location_id uuid;
 v_goal_id uuid;
 v_locations_count integer;
 v_unit text;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_title is null or length(trim(p_title)) not between 2 and 120
  or (p_description is not null and length(trim(p_description))>1000)
  or p_goal_type not in ('manual','sales_count','sales_revenue','expense_limit','stock_quantity')
  or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999
  or p_unit_label is null or length(trim(p_unit_label)) not between 1 and 24
  or p_starts_on is null or p_due_on is null or p_due_on<p_starts_on
  or p_location_ids is null or cardinality(p_location_ids)<2 or cardinality(p_location_ids)>50
  or (p_goal_type='stock_quantity') is distinct from (p_product_id is not null) then
  raise exception 'invalid_goal_campaign' using errcode='22023';
 end if;
 if cardinality(p_location_ids)<>(select count(distinct x) from unnest(p_location_ids) x) then
  raise exception 'duplicate_campaign_location' using errcode='22023';
 end if;
 if p_goal_type='stock_quantity' and not private.has_permission(p_organization_id,'stock.read') then
  raise exception 'stock_permission_required' using errcode='42501';
 elsif p_goal_type in ('sales_revenue','expense_limit') and not private.has_permission(p_organization_id,'finance.read') then
  raise exception 'finance_permission_required' using errcode='42501';
 elsif p_goal_type='sales_count' and not private.has_permission(p_organization_id,'sales.read') then
  raise exception 'sales_permission_required' using errcode='42501';
 end if;
 if p_product_id is not null and not exists(select 1 from public.products p
  where p.id=p_product_id and p.organization_id=p_organization_id and p.track_inventory and p.is_active) then
  raise exception 'invalid_goal_product' using errcode='22023';
 end if;
 select count(*) into v_locations_count from public.locations l
 where l.organization_id=p_organization_id and l.id=any(p_location_ids) and l.is_active
  and private.can_access_location(l.id);
 if v_locations_count<>cardinality(p_location_ids) then
  raise exception 'campaign_location_forbidden_or_inactive' using errcode='42501';
 end if;
 v_unit:=case when p_goal_type in ('sales_revenue','expense_limit')
  then (select o.base_currency from public.organizations o where o.id=p_organization_id)
  when p_goal_type='stock_quantity' then (select p.unit_code from public.products p where p.id=p_product_id)
  else trim(p_unit_label) end;
 insert into public.goal_campaigns(organization_id,title,description,goal_type,target_value,unit_label,starts_on,due_on,product_id,created_by)
 values(p_organization_id,trim(p_title),nullif(trim(coalesce(p_description,'')),''),p_goal_type,p_target_value,v_unit,p_starts_on,p_due_on,p_product_id,(select auth.uid()))
 returning id into v_campaign_id;
 foreach v_location_id in array p_location_ids loop
  v_goal_id:=public.create_goal(p_organization_id,v_location_id,p_title,p_description,p_goal_type,p_target_value,v_unit,p_starts_on,p_due_on,p_product_id);
  insert into public.goal_campaign_locations(organization_id,campaign_id,location_id,goal_id)
  values(p_organization_id,v_campaign_id,v_location_id,v_goal_id);
 end loop;
 return v_campaign_id;
end;
$function$;

revoke all on function public.create_goal_campaign(uuid,text,text,text,numeric,text,date,date,uuid[],uuid) from public,anon;
grant execute on function public.create_goal_campaign(uuid,text,text,text,numeric,text,date,date,uuid[],uuid) to authenticated,service_role;

commit;
