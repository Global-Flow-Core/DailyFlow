-- Verify covering indexes exist for the HR foreign keys identified by the advisor.
do $$
declare
  v_missing text[];
begin
  select array_agg(expected.index_name)
    into v_missing
  from (values
    ('employee_locations_employee_org_fk_idx'),
    ('employee_locations_location_org_fk_idx'),
    ('employees_created_by_fk_idx'),
    ('employees_departed_by_fk_idx'),
    ('employees_user_id_fk_idx')
  ) as expected(index_name)
  where to_regclass('public.' || expected.index_name) is null;

  if coalesce(array_length(v_missing, 1), 0) > 0 then
    raise exception 'missing_hr_foreign_key_indexes: %', array_to_string(v_missing, ', ');
  end if;
end $$;
