-- Employee self-service reads must be explicitly permission-gated.
do $$
declare
  v_table text;
  v_policy text;
  v_permission text;
  v_qual text;
begin
  for v_table, v_policy, v_permission in
    select * from (values
      ('employees','employees_select_authorized','myhr.read'),
      ('employee_attendance','employee_attendance_read_authorized','myhr.read'),
      ('employee_leave_requests','employee_leave_read_authorized','myhr.read'),
      ('employee_reviews','employee_reviews_read_authorized','myhr.read'),
      ('employee_contracts','employee_contracts_read_authorized','contracts.read')
    ) as expected(table_name, policy_name, permission_code)
  loop
    select qual into v_qual from pg_policies
    where schemaname='public' and tablename=v_table and policyname=v_policy;
    if v_qual is null then raise exception 'hr_self_policy_missing: %',v_table; end if;
    if position('is_active_org_member' in v_qual)=0 then
      raise exception 'hr_self_policy_missing_active_membership_guard: %',v_table;
    end if;
    if position(permission_code in v_qual)=0 then
      raise exception 'hr_self_policy_missing_permission_guard: % (% )',v_table,permission_code;
    end if;
  end loop;
end
$$;
select 'HR self-service reads require active membership and explicit permission' as result;
