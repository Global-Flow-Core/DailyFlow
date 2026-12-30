-- HR self-service policies must revoke personal record visibility when org membership ends.
do $$
declare
  v_table text;
  v_policy text;
  v_qual text;
begin
  foreach v_table in array array[
    'employees',
    'employee_attendance',
    'employee_leave_requests',
    'employee_reviews',
    'employee_contracts'
  ] loop
    v_policy := case v_table
      when 'employees' then 'employees_select_authorized'
      when 'employee_attendance' then 'employee_attendance_read_authorized'
      when 'employee_leave_requests' then 'employee_leave_read_authorized'
      when 'employee_reviews' then 'employee_reviews_read_authorized'
      else 'employee_contracts_read_authorized'
    end;

    select qual into v_qual
    from pg_policies
    where schemaname = 'public'
      and tablename = v_table
      and policyname = v_policy;

    if v_qual is null then
      raise exception 'hr_self_policy_missing: %', v_table;
    end if;
    if v_qual not like '%is_active_org_member%' then
      raise exception 'hr_self_policy_missing_active_membership_guard: %', v_table;
    end if;
  end loop;
end
$$;

select 'HR personal records require active organization membership' as result;
