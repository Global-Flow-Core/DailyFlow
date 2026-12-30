-- Customer feedback must respect each member's establishment assignment.
do $$
declare
  v_read_policy text;
  v_update_function text;
begin
  select qual into v_read_policy
  from pg_policies
  where schemaname='public'
    and tablename='customer_feedback'
    and policyname='customer_feedback_read'
    and cmd='SELECT';

  if v_read_policy is null then
    raise exception 'customer_feedback_read_policy_missing';
  end if;
  if v_read_policy not like '%can_access_location%' then
    raise exception 'customer_feedback_read_missing_location_scope';
  end if;
  if v_read_policy not like '%feedback.read%' or v_read_policy not like '%feedback.manage%' then
    raise exception 'customer_feedback_read_missing_permission_guard';
  end if;

  select pg_get_functiondef('public.update_customer_feedback_status(uuid,uuid,text)'::regprocedure)
    into v_update_function;
  if v_update_function not like '%can_access_location%' then
    raise exception 'customer_feedback_status_update_missing_location_scope';
  end if;
  if v_update_function not like '%feedback.manage%' then
    raise exception 'customer_feedback_status_update_missing_permission_guard';
  end if;
end
$$;

select 'Customer feedback reads and status updates require establishment access' as result;
