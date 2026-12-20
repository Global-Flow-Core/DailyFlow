-- Directory and assignment reads must honor employees.read or hr.read, plus location scope.
do $$
declare v_employees text; v_locations text;
begin
 select qual into v_employees from pg_policies
 where schemaname='public' and tablename='employees' and policyname='employees_select_authorized';
 select qual into v_locations from pg_policies
 where schemaname='public' and tablename='employee_locations' and policyname='employee_locations_select_authorized';
 if v_employees is null or position('employees.read' in v_employees)=0
   or position('hr.read' in v_employees)=0 or position('can_access_location' in v_employees)=0 then
  raise exception 'employee_directory_read_policy_mismatch';
 end if;
 if v_locations is null or position('employees.read' in v_locations)=0
   or position('hr.read' in v_locations)=0 or position('can_access_location' in v_locations)=0 then
  raise exception 'employee_location_read_policy_mismatch';
 end if;
end
$$;
select 'Employee directory and establishment assignments match employees.read/hr.read permissions and location scope' as result;
