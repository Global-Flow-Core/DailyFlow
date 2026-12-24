do $$
declare
  v_qual text;
begin
  select pg_get_expr(polqual, polrelid)
    into v_qual
  from pg_policy
  where polrelid = 'public.organization_promotion_locations'::regclass
    and polname = 'organization_promotion_locations_read';

  if v_qual is null then
    raise exception 'promotion_location_read_policy_missing';
  end if;

  if position('can_access_location' in v_qual) = 0 then
    raise exception 'promotion_location_read_policy_missing_location_scope';
  end if;

  if position('organization_id' in v_qual) = 0 then
    raise exception 'promotion_location_read_policy_missing_org_scope';
  end if;

  if not has_table_privilege('anon', 'public.organization_promotion_locations', 'SELECT') = false then
    raise exception 'anonymous_role_must_not_read_promotion_locations';
  end if;
end;
$$;

select 'Promotion location reads require organization permission and assigned location access'
  as result;
