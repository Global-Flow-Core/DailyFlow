-- Transactional Phase 3 budget and expense reconciliation scenarios.
-- Run against staging with an owner who can access at least two active locations.
-- All QA fixtures are rolled back at the end.

begin;

do $test$
declare
  v_org uuid;
  v_user uuid;
  v_session_id uuid;
  v_locations uuid[];
  v_hq uuid;
  v_other uuid;
  v_today date;
  v_category text := 'QA-BUDGET-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  v_budget_hq uuid;
  v_budget_other uuid;
  v_actual bigint;
  v_count bigint;
  v_audit_count bigint;
begin
  select o.id,o.owner_user_id,
         (select s.id from auth.sessions s where s.user_id=o.owner_user_id and s.not_after>now() order by s.created_at desc limit 1),
         array_agg(l.id order by l.is_primary desc,l.created_at asc)
    into v_org,v_user,v_session_id,v_locations
  from public.organizations o
  join public.locations l on l.organization_id=o.id and l.is_active
  group by o.id,o.owner_user_id
  having count(*)>=2
  order by o.created_at desc
  limit 1;
  if v_org is null or coalesce(array_length(v_locations,1),0)<2 then
    raise exception 'two_active_locations_required_for_budget_test';
  end if;
  if v_session_id is null then
    raise exception 'active_owner_session_required_for_budget_test';
  end if;
  v_hq:=v_locations[1];
  v_other:=v_locations[2];
  v_today:=current_date;
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub',v_user::text,'session_id',v_session_id::text,'role','authenticated')::text,
    true
  );
  perform set_config('request.jwt.claim.session_id',v_session_id::text,true);
  if not private.has_permission(v_org,'finance.manage')
     or not private.can_access_location(v_hq)
     or not private.can_access_location(v_other) then
    raise exception 'staging_owner_budget_permissions_missing';
  end if;

  select budget_id into v_budget_hq
  from public.create_budget(v_org,v_hq,v_category,500000,'XOF',v_today-10,v_today+10,'QA budget HQ');
  if v_budget_hq is null then raise exception 'hq_budget_not_created'; end if;

  -- Same category and overlapping period must be rejected in the same location.
  begin
    perform * from public.create_budget(v_org,v_hq,v_category,700000,'XOF',v_today-5,v_today+5,'QA overlapping');
    raise exception 'overlapping_budget_was_not_rejected';
  exception when sqlstate '23505' then
    if sqlerrm<>'overlapping_budget' then raise; end if;
  end;

  -- Two expense entries are aggregated into the HQ budget's actual amount.
  perform * from public.create_expense(
    v_org,v_hq,v_category,'QA expense one',150000,'XOF',v_today,'bank_transfer','QA vendor','QA-BUDGET-1'
  );
  perform * from public.create_expense(
    v_org,v_hq,v_category,'QA expense two',200000,'XOF',v_today,'cash','QA vendor','QA-BUDGET-2'
  );

  select actual_amount_minor,expense_count into v_actual,v_count
  from public.budget_actuals where budget_id=v_budget_hq;
  if v_actual<>350000 or v_count<>2 then
    raise exception 'hq_budget_actuals_mismatch: amount %, count %',v_actual,v_count;
  end if;

  -- Same category is independent in another establishment.
  select budget_id into v_budget_other
  from public.create_budget(v_org,v_other,v_category,300000,'XOF',v_today-10,v_today+10,'QA budget other');
  perform * from public.create_expense(
    v_org,v_other,v_category,'QA other location expense',100000,'XOF',v_today,'cash','QA vendor','QA-BUDGET-3'
  );
  select actual_amount_minor,expense_count into v_actual,v_count
  from public.budget_actuals where budget_id=v_budget_other;
  if v_actual<>100000 or v_count<>1 then
    raise exception 'second_location_budget_actuals_mismatch: amount %, count %',v_actual,v_count;
  end if;

  -- Target update is audited with before/after values.
  perform public.update_budget_target(v_org,v_hq,v_budget_hq,600000,'QA revised target');
  if not exists(
    select 1 from public.budgets
    where id=v_budget_hq and amount_minor=600000 and notes='QA revised target'
  ) then raise exception 'budget_target_update_not_applied'; end if;
  select count(*) into v_audit_count
  from public.budget_audit_events
  where budget_id=v_budget_hq
    and previous_values->>'amount_minor'='500000'
    and new_values->>'amount_minor'='600000';
  if v_audit_count<>1 then raise exception 'budget_target_audit_event_missing_or_incorrect'; end if;

  -- Archiving preserves the historical actuals, but blocks further mutation.
  perform public.archive_budget(v_org,v_hq,v_budget_hq);
  if not exists(select 1 from public.budgets where id=v_budget_hq and status='archived') then
    raise exception 'budget_archive_failed';
  end if;
  select actual_amount_minor,expense_count into v_actual,v_count
  from public.budget_actuals where budget_id=v_budget_hq;
  if v_actual<>350000 or v_count<>2 then
    raise exception 'archived_budget_actuals_not_preserved';
  end if;
  begin
    perform public.update_budget_target(v_org,v_hq,v_budget_hq,650000,'QA invalid archived edit');
    raise exception 'archived_budget_target_update_was_not_rejected';
  exception when sqlstate '22023' then
    if sqlerrm<>'budget_not_active' then raise; end if;
  end;

  raise notice 'PASS: budget overlap protection, expense aggregation, location isolation, target audit and archive history';
end
$test$;

rollback;

select 'Phase 3 transactional budget reconciliation scenarios passed; all fixtures rolled back' as result;
