do $$
declare
  v_history_policy text;
  v_shares_policy text;
  v_disputes_policy text;
  v_reviews_policy text;
begin
  select qual into v_history_policy from pg_policies where schemaname='public' and tablename='employee_career_history' and policyname='employee_career_history_read_authorized';
  select qual into v_shares_policy from pg_policies where schemaname='public' and tablename='employee_career_shares' and policyname='employee_career_shares_read_authorized';
  select qual into v_disputes_policy from pg_policies where schemaname='public' and tablename='employee_review_disputes' and policyname='employee_review_disputes_read_authorized';
  select qual into v_reviews_policy from pg_policies where schemaname='public' and tablename='employee_reviews' and policyname='employee_reviews_read_authorized';

  if v_history_policy is null or v_history_policy not ilike '%employee_user_id%' or v_history_policy ilike '%career.employer.read%' then raise exception 'career_history_not_employee_private'; end if;
  if v_shares_policy is null or v_shares_policy not ilike '%employee_user_id%' or v_shares_policy ilike '%career.employer.read%' then raise exception 'career_share_records_not_employee_private'; end if;
  if v_disputes_policy is null or v_disputes_policy ilike '%employee_career_shares%' then raise exception 'career_disputes_still_exposed_through_cross_company_shares'; end if;
  if v_reviews_policy is null or v_reviews_policy ilike '%has_active_career_share%' then raise exception 'reviews_still_exposed_through_cross_company_shares'; end if;
  if has_function_privilege('authenticated','public.share_employee_career_profile(uuid,integer)','EXECUTE') then raise exception 'career_profile_sharing_endpoint_still_callable'; end if;
  if not has_function_privilege('authenticated','public.revoke_employee_career_profile(uuid)','EXECUTE') then raise exception 'employee_cannot_revoke_legacy_career_share'; end if;
end $$;
select 'Career privacy until DailyFlow Talent verified' as result;
