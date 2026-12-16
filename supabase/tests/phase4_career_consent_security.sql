-- Read-only assertions for consent-based career sharing and right of reply.
do $$
declare
  v_public regprocedure;
  v_private regprocedure;
  v_names text[] := array[
    'create_employee_career_history(uuid,uuid,uuid,text,text,text,date,date,text)',
    'share_employee_career_profile(uuid,integer)',
    'revoke_employee_career_profile(uuid)',
    'submit_employee_review_dispute(uuid,text)',
    'respond_employee_review_dispute(uuid,text,boolean)'
  ];
  v_name text;
begin
  if not (select relrowsecurity from pg_class where oid='public.employee_career_shares'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.employee_career_history'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.employee_review_disputes'::regclass) then
    raise exception 'career_rls_must_be_enabled';
  end if;

  if has_table_privilege('anon','public.employee_career_shares','SELECT')
     or has_table_privilege('anon','public.employee_career_history','SELECT')
     or has_table_privilege('anon','public.employee_review_disputes','SELECT')
     or has_table_privilege('authenticated','public.employee_career_shares','INSERT')
     or has_table_privilege('authenticated','public.employee_career_shares','UPDATE')
     or has_table_privilege('authenticated','public.employee_career_history','INSERT')
     or has_table_privilege('authenticated','public.employee_career_history','UPDATE')
     or has_table_privilege('authenticated','public.employee_review_disputes','INSERT')
     or has_table_privilege('authenticated','public.employee_review_disputes','UPDATE') then
    raise exception 'career_table_mutations_must_use_rpcs';
  end if;

  if not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_career_history'
      and policyname='employee_career_history_read_authorized'
      and qual like '%auth.uid%' and qual like '%career.employer.read%')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_reviews'
      and policyname='employee_reviews_read_authorized' and qual like '%has_active_career_share%')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='employee_review_disputes'
      and policyname='employee_review_disputes_read_authorized' and qual like '%auth.uid%') then
    raise exception 'career_consent_or_employee_read_policies_missing';
  end if;

  if not exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
      join public.permissions p on p.id=rp.permission_id where r.code='employee' and p.code='career.read')
     or exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
      join public.permissions p on p.id=rp.permission_id where r.code='employee' and p.code='career.employer.read')
     or exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id
      join public.permissions p on p.id=rp.permission_id where r.code='employee' and p.code='career.manage') then
    raise exception 'employee_career_permissions_not_least_privilege';
  end if;

  if not (select prosecdef from pg_proc where oid='private.has_active_career_share(uuid,uuid)'::regprocedure)
     or not ((select proconfig from pg_proc where oid='private.has_active_career_share(uuid,uuid)'::regprocedure) @> array['search_path=""'])
     or has_function_privilege('anon','private.has_active_career_share(uuid,uuid)'::regprocedure,'EXECUTE') then
    raise exception 'career_shared_review_policy_helper_security_invalid';
  end if;

  foreach v_name in array v_names loop
    v_public := ('public.' || v_name)::regprocedure;
    v_private := ('private.' || replace(v_name,'(', '_internal('))::regprocedure;
    if (select prosecdef from pg_proc where oid=v_public)
       or has_function_privilege('anon',v_public,'EXECUTE')
       or not has_function_privilege('authenticated',v_public,'EXECUTE') then
      raise exception 'career_public_rpc_must_be_invoker_and_restricted: %',v_public;
    end if;
    if not (select prosecdef from pg_proc where oid=v_private)
       or not ((select proconfig from pg_proc where oid=v_private) @> array['search_path=""'])
       or has_function_privilege('anon',v_private,'EXECUTE')
       or not has_function_privilege('authenticated',v_private,'EXECUTE') then
      raise exception 'career_private_helper_security_invalid: %',v_private;
    end if;
  end loop;
end
$$;
select 'Phase 4D career consent and dispute security verified' as result;
