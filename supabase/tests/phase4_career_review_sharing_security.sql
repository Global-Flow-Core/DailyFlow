-- Regression assertions for explicit career-profile sharing of prior reviews.
do $$
declare
  v_qual text;
begin
  if not (select relrowsecurity from pg_class where oid='public.employee_reviews'::regclass) then
    raise exception 'employee_reviews_rls_must_be_enabled';
  end if;

  select qual into v_qual
  from pg_policies
  where schemaname='public'
    and tablename='employee_reviews'
    and policyname='employee_reviews_read_shared_career'
    and cmd='SELECT'
    and 'authenticated'=any(roles);

  if v_qual is null then
    raise exception 'shared_career_reviews_policy_missing';
  end if;

  if position('employee_career_shares' in v_qual)=0
     or position('revoked_at' in v_qual)=0
     or position('expires_at' in v_qual)=0
     or position('career.employer.read' in v_qual)=0
     or position('employee_reviews.employee_id' in v_qual)=0
     or position('employee_reviews.organization_id' in v_qual)=0 then
    raise exception 'shared_career_reviews_policy_missing_scope_guards';
  end if;

  if has_table_privilege('anon','public.employee_reviews','SELECT') then
    raise exception 'anonymous_review_select_must_remain_disabled';
  end if;
end
$$;
select 'Explicit career review sharing boundaries verified' as result;
