create or replace function public.terminate_employee(
  p_organization_id uuid, p_employee_id uuid, p_reason text, p_departure_date date, p_notes text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare v_employee_user_id uuid; v_member_role_code text;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
  if not private.has_permission(p_organization_id,'hr.manage')
     or (not private.is_org_owner(p_organization_id) and not exists (
       select 1 from public.organization_members actor
       join public.roles actor_role on actor_role.id=actor.role_id
       where actor.organization_id=p_organization_id and actor.user_id=(select auth.uid())
         and actor.status='active' and actor_role.code='admin'
     )) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_reason is null or p_reason not in ('dismissal','resignation','contract_end','mutual_agreement','retirement','other')
     or p_departure_date is null or p_departure_date > current_date + 1
     or (p_notes is not null and length(trim(p_notes)) > 1000) then
    raise exception 'invalid_departure' using errcode='22023';
  end if;
  select e.user_id into v_employee_user_id from public.employees e
  where e.id=p_employee_id and e.organization_id=p_organization_id and e.status <> 'terminated' for update;
  if not found then raise exception 'employee_not_active' using errcode='P0002'; end if;
  if not exists (
    select 1 from public.employee_locations el where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id and private.can_access_location(el.location_id)
  ) or exists (
    select 1 from public.employee_locations el where el.employee_id=p_employee_id
      and el.organization_id=p_organization_id and not private.can_access_location(el.location_id)
  ) then raise exception 'forbidden' using errcode='42501'; end if;
  if v_employee_user_id is not null then
    select r.code into v_member_role_code from public.organization_members m
    join public.roles r on r.id=m.role_id
    where m.organization_id=p_organization_id and m.user_id=v_employee_user_id
      and m.status <> 'terminated' for update of m;
    if v_member_role_code in ('owner','admin') then raise exception 'protected_member_role' using errcode='42501'; end if;
    update public.organization_members
    set status='terminated', departure_reason=p_reason, departure_date=p_departure_date,
        departure_notes=nullif(trim(coalesce(p_notes,'')),''), departed_at=now(),
        departed_by=(select auth.uid()), updated_at=now()
    where organization_id=p_organization_id and user_id=v_employee_user_id and status <> 'terminated';
  end if;
  update public.employees
  set status='terminated', departure_reason=p_reason, departure_date=p_departure_date,
      departure_notes=nullif(trim(coalesce(p_notes,'')),''), departed_at=now(),
      departed_by=(select auth.uid()), updated_at=now()
  where id=p_employee_id and organization_id=p_organization_id and status <> 'terminated';
end;
$function$;
revoke all on function public.terminate_employee(uuid,uuid,text,date,text) from public, anon;
grant execute on function public.terminate_employee(uuid,uuid,text,date,text) to authenticated;
