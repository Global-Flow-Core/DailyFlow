-- Career sharing remains active while employee_reviews uses one SELECT policy.
do $$
declare
  v_policy_count integer;
  v_policy_qual text;
begin
  select count(*), max(qual)
    into v_policy_count, v_policy_qual
  from pg_policies
  where schemaname = 'public'
    and tablename = 'employee_reviews'
    and cmd = 'SELECT'
    and 'authenticated' = any(roles);

  if v_policy_count <> 1 then
    raise exception 'employee_reviews_should_have_one_authenticated_select_policy_found_%', v_policy_count;
  end if;

  if v_policy_qual not like '%career.employer.read%'
     or v_policy_qual not like '%employee_career_shares%'
     or v_policy_qual not like '%reviews.read%' then
    raise exception 'employee_reviews_policy_missing_expected_access_branches';
  end if;
end $$;
