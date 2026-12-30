-- Self-service mutations must respect myhr.read even when called directly.
do $$
declare v_attendance text; v_leave text;
begin
 select pg_get_functiondef('private.record_employee_attendance_internal(uuid,uuid,uuid,text)'::regprocedure) into v_attendance;
 select pg_get_functiondef('private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text)'::regprocedure) into v_leave;
 if position('myhr.read' in v_attendance)=0 or position('attendance.manage' in v_attendance)=0 then
   raise exception 'attendance_self_service_permission_guard_missing';
 end if;
 if position('myhr.read' in v_leave)=0 or position('hr.manage' in v_leave)=0 then
   raise exception 'leave_self_service_permission_guard_missing';
 end if;
 if not (select prosecdef from pg_proc where oid='private.record_employee_attendance_internal(uuid,uuid,uuid,text)'::regprocedure)
    or not (select prosecdef from pg_proc where oid='private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text)'::regprocedure)
    or has_function_privilege('anon','private.record_employee_attendance_internal(uuid,uuid,uuid,text)'::regprocedure,'EXECUTE')
    or has_function_privilege('anon','private.create_employee_leave_request_internal(uuid,uuid,uuid,text,date,date,text)'::regprocedure,'EXECUTE') then
   raise exception 'employee_self_service_rpc_security_invalid';
 end if;
end $$;
select 'Phase 4 employee self-service permission boundaries verified' as result;
