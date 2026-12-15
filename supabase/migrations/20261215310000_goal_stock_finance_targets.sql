-- Extend company goals with permission-gated inventory and finance metrics.
begin;

alter table public.goals
  add column product_id uuid null references public.products(id) on delete restrict;

alter table public.goals drop constraint goals_goal_type_check;
alter table public.goals add constraint goals_goal_type_check
  check(goal_type in ('manual','sales_count','sales_revenue','expense_limit','stock_quantity'));
alter table public.goals add constraint goals_product_type_check
  check((goal_type='stock_quantity' and product_id is not null) or (goal_type<>'stock_quantity' and product_id is null));

drop policy if exists goals_select_authorized on public.goals;
create policy goals_select_authorized on public.goals
 for select to authenticated
 using(
  private.has_permission(organization_id,'goals.read')
  and private.can_access_location(location_id)
  and (
   (goal_type in ('manual','sales_count'))
   or (goal_type='stock_quantity' and private.has_permission(organization_id,'stock.read'))
   or (goal_type in ('sales_revenue','expense_limit') and private.has_permission(organization_id,'finance.read'))
  )
 );

drop function if exists public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date);
create function public.create_goal(
 p_organization_id uuid,p_location_id uuid,p_title text,p_description text,
 p_goal_type text,p_target_value numeric,p_unit_label text,p_starts_on date,p_due_on date,
 p_product_id uuid default null
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if not private.has_permission(p_organization_id,'goals.manage') or not private.can_access_location(p_location_id) then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if p_goal_type='stock_quantity' and not private.has_permission(p_organization_id,'stock.read') then
  raise exception 'stock_permission_required' using errcode='42501';
 end if;
 if p_goal_type in ('sales_revenue','expense_limit') and not private.has_permission(p_organization_id,'finance.read') then
  raise exception 'finance_permission_required' using errcode='42501';
 end if;
 if p_goal_type='sales_count' and not private.has_permission(p_organization_id,'sales.read') then
  raise exception 'sales_permission_required' using errcode='42501';
 end if;
 if p_title is null or length(trim(p_title)) not between 2 and 120
  or (p_description is not null and length(trim(p_description))>1000)
  or p_goal_type not in ('manual','sales_count','sales_revenue','expense_limit','stock_quantity')
  or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999
  or p_unit_label is null or length(trim(p_unit_label)) not between 1 and 24
  or p_starts_on is null or p_due_on is null or p_due_on<p_starts_on
  or ((p_goal_type='stock_quantity') is distinct from (p_product_id is not null)) then
  raise exception 'invalid_goal' using errcode='22023';
 end if;
 if p_product_id is not null and not exists(
  select 1 from public.products p
  where p.id=p_product_id and p.organization_id=p_organization_id
   and p.track_inventory=true and p.is_active=true
 ) then raise exception 'invalid_goal_product' using errcode='22023'; end if;
 insert into public.goals(organization_id,location_id,title,description,goal_type,target_value,unit_label,starts_on,due_on,created_by,product_id)
 values(p_organization_id,p_location_id,trim(p_title),nullif(trim(coalesce(p_description,'')),''),p_goal_type,p_target_value,trim(p_unit_label),p_starts_on,p_due_on,(select auth.uid()),p_product_id)
 returning id into v_id;
 return v_id;
end;
$function$;
revoke all on function public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date,numeric) from public,anon;
revoke all on function public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date,uuid) from public,anon;
grant execute on function public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date,uuid) to authenticated,service_role;

create or replace function private.capture_goal_audit_event()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_old jsonb; v_new jsonb; v_event text;
begin
 if tg_op='INSERT' then
  v_new:=jsonb_build_object('title',new.title,'description',new.description,'goal_type',new.goal_type,'product_id',new.product_id,'target_value',new.target_value,'current_value',new.current_value,'unit_label',new.unit_label,'starts_on',new.starts_on,'due_on',new.due_on,'status',new.status);
  insert into public.goal_audit_events(organization_id,location_id,goal_id,actor_user_id,event_type,new_values)
  values(new.organization_id,new.location_id,new.id,(select auth.uid()),'created',v_new);
  return new;
 elsif tg_op='DELETE' then
  v_old:=jsonb_build_object('title',old.title,'description',old.description,'goal_type',old.goal_type,'product_id',old.product_id,'target_value',old.target_value,'current_value',old.current_value,'unit_label',old.unit_label,'starts_on',old.starts_on,'due_on',old.due_on,'status',old.status);
  insert into public.goal_audit_events(organization_id,location_id,goal_id,actor_user_id,event_type,old_values)
  values(old.organization_id,old.location_id,old.id,(select auth.uid()),'deleted',v_old);
  return old;
 else
  v_old:=jsonb_build_object('title',old.title,'description',old.description,'goal_type',old.goal_type,'product_id',old.product_id,'target_value',old.target_value,'current_value',old.current_value,'unit_label',old.unit_label,'starts_on',old.starts_on,'due_on',old.due_on,'status',old.status);
  v_new:=jsonb_build_object('title',new.title,'description',new.description,'goal_type',new.goal_type,'product_id',new.product_id,'target_value',new.target_value,'current_value',new.current_value,'unit_label',new.unit_label,'starts_on',new.starts_on,'due_on',new.due_on,'status',new.status);
  if v_old is distinct from v_new then
   if old.status is distinct from new.status then v_event:='status_changed';
   elsif old.current_value is distinct from new.current_value then v_event:='progress_updated';
   else v_event:='goal_updated'; end if;
   insert into public.goal_audit_events(organization_id,location_id,goal_id,actor_user_id,event_type,old_values,new_values)
   values(new.organization_id,new.location_id,new.id,(select auth.uid()),v_event,v_old,v_new);
  end if;
  return new;
 end if;
end;
$function$;

commit;
