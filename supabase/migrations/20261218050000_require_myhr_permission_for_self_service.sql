-- Employee self-service mutations must honor the employee portal permission.
create or replace function private.record_employee_attendance_internal(
  p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_action text
) returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_date date; v_id uuid; v_timezone text;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if p_action not in ('check_in','check_out') then raise exception 'invalid_attendance_action' using errcode='22023'; end if;
 if not exists(
   select 1 from public.employees e join public.employee_locations el on el.employee_id=e.id
   where e.id=p_employee_id and e.organization_id=p_organization_id
     and el.location_id=p_location_id and e.status='active'
     and ((e.user_id=(select auth.uid()) and private.has_permission(p_organization_id,'myhr.read'))
       or private.has_permission(p_organization_id,'attendance.manage'))
     and private.can_access_location(p_location_id)
 ) then raise exception 'forbidden' using errcode='42501'; end if;
 select coalesce(nullif(l.timezone,''),o.timezone,'Africa/Abidjan') into v_timezone
 from public.locations l join public.organizations o on o.id=l.organization_id
 where l.id=p_location_id and l.organization_id=p_organization_id and l.is_active=true;
 if v_timezone is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=v_timezone) then v_timezone:='Africa/Abidjan'; end if;
 v_date:=timezone(v_timezone,now())::date;
 if p_action='check_in' then
   insert into public.employee_attendance(organization_id,employee_id,location_id,work_date,check_in_at,created_by,updated_by)
   values(p_organization_id,p_employee_id,p_location_id,v_date,now(),(select auth.uid()),(select auth.uid()))
   on conflict(employee_id,location_id,work_date) do update
     set check_in_at=coalesce(public.employee_attendance.check_in_at,excluded.check_in_at),
         updated_at=now(),updated_by=(select auth.uid())
     where public.employee_attendance.check_in_at is null returning id into v_id;
   if v_id is null then raise exception 'attendance_already_started' using errcode='23505'; end if;
 else
   update public.employee_attendance set check_out_at=now(),updated_at=now(),updated_by=(select auth.uid())
   where organization_id=p_organization_id and employee_id=p_employee_id and location_id=p_location_id
     and work_date=v_date and check_in_at is not null and check_out_at is null returning id into v_id;
   if v_id is null then raise exception 'attendance_check_in_required_or_already_closed' using errcode='22023'; end if;
 end if;
 return v_id;
end;
$function$;

create or replace function private.create_employee_leave_request_internal(
  p_organization_id uuid,p_employee_id uuid,p_location_id uuid,p_leave_type text,
  p_start_date date,p_end_date date,p_reason text default null
) returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if p_leave_type not in ('annual','sick','unpaid','parental','exceptional','other')
   or p_start_date is null or p_end_date is null or p_end_date<p_start_date
   or p_end_date-p_start_date>365 or (p_reason is not null and length(p_reason)>1000) then
   raise exception 'invalid_leave_request' using errcode='22023';
 end if;
 if not exists(
   select 1 from public.employees e join public.employee_locations el on el.employee_id=e.id
   where e.id=p_employee_id and e.organization_id=p_organization_id
     and el.location_id=p_location_id and e.status='active'
     and ((e.user_id=(select auth.uid()) and private.has_permission(p_organization_id,'myhr.read'))
       or private.has_permission(p_organization_id,'hr.manage'))
     and private.can_access_location(p_location_id)
 ) then raise exception 'forbidden' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_employee_id::text,0));
 if exists(select 1 from public.employee_leave_requests r where r.employee_id=p_employee_id
   and r.status in ('pending','approved')
   and daterange(r.start_date,r.end_date,'[]') && daterange(p_start_date,p_end_date,'[]')) then
   raise exception 'leave_request_overlap' using errcode='23P01';
 end if;
 insert into public.employee_leave_requests(organization_id,employee_id,location_id,leave_type,start_date,end_date,reason)
 values(p_organization_id,p_employee_id,p_location_id,p_leave_type,p_start_date,p_end_date,
   nullif(trim(coalesce(p_reason,'')),'')) returning id into v_id;
 return v_id;
end;
$function$;
