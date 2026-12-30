-- Restrict raw sales-row reads to users with financial read permission.
-- Non-financial roles receive a purpose-built operational projection instead.
drop policy if exists sales_select on public.sales;
create policy sales_select on public.sales
for select to authenticated
using (
  private.has_permission(organization_id, 'sales.read')
  and private.has_permission(organization_id, 'finances.read')
  and private.can_access_location(location_id)
);

create or replace function public.get_sales_operational_rows(
  p_organization_id uuid,
  p_location_id uuid
)
returns table(
  id uuid,
  sale_number text,
  status text,
  sold_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null
     or not private.has_permission(p_organization_id, 'sales.read')
     or not private.can_access_location(p_location_id)
     or not exists (
       select 1 from public.locations l
       where l.id = p_location_id
         and l.organization_id = p_organization_id
         and l.is_active = true
     )
  then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select s.id, s.sale_number, s.status, s.sold_at, s.created_at
  from public.sales s
  where s.organization_id = p_organization_id
    and s.location_id = p_location_id
  order by s.sold_at desc nulls last, s.created_at desc
  limit 50;
end;
$function$;

revoke all on function public.get_sales_operational_rows(uuid, uuid) from public, anon;
grant execute on function public.get_sales_operational_rows(uuid, uuid) to authenticated;

-- Non-managers may complete or cancel only their own draft sale.
do $migration$
declare
  v_definition text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef('public.complete_sale(uuid,uuid,uuid,bigint,text,text)'::regprocedure)
    into v_definition;
  v_old := 'if v_sale.status<>''draft'' then raise exception ''sale_not_draft'' using errcode=''22023''; end if;';
  v_new := 'if v_sale.status<>''draft'' then raise exception ''sale_not_draft'' using errcode=''22023''; end if; if not private.has_permission(p_organization_id,''sales.manage'') and v_sale.created_by <> (select auth.uid()) then raise exception ''forbidden'' using errcode=''42501''; end if;';
  if position(v_old in v_definition) = 0 then
    raise exception 'complete_sale draft guard did not match expected source';
  end if;
  execute replace(v_definition, v_old, v_new);

  select pg_get_functiondef('public.void_sale_draft(uuid,uuid,uuid)'::regprocedure)
    into v_definition;
  if position(v_old in v_definition) = 0 then
    raise exception 'void_sale_draft draft guard did not match expected source';
  end if;
  execute replace(v_definition, v_old, v_new);
end;
$migration$;
