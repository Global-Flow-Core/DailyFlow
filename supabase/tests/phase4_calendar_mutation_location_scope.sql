-- Calendar updates and deletions must enforce the same establishment scope as reads.
do $$
declare
  v_update_using text;
  v_update_check text;
  v_delete_using text;
begin
  select qual, with_check into v_update_using, v_update_check
  from pg_policies
  where schemaname='public'
    and tablename='calendar_events'
    and policyname='calendar_events_update'
    and cmd='UPDATE';

  select qual into v_delete_using
  from pg_policies
  where schemaname='public'
    and tablename='calendar_events'
    and policyname='calendar_events_delete'
    and cmd='DELETE';

  if v_update_using is null or v_update_check is null or v_delete_using is null then
    raise exception 'calendar_mutation_policy_missing';
  end if;
  if v_update_using not like '%can_access_location%' then
    raise exception 'calendar_update_using_missing_location_scope';
  end if;
  if v_update_check not like '%can_access_location%' then
    raise exception 'calendar_update_check_missing_location_scope';
  end if;
  if v_delete_using not like '%can_access_location%' then
    raise exception 'calendar_delete_missing_location_scope';
  end if;
  if v_update_using not like '%is_active_org_member%'
     or v_update_check not like '%is_active_org_member%'
     or v_delete_using not like '%is_active_org_member%' then
    raise exception 'calendar_mutation_missing_active_membership_guard';
  end if;
  if v_update_using not like '%calendar.manage%'
     or v_delete_using not like '%calendar.manage%' then
    raise exception 'calendar_mutation_missing_manage_permission';
  end if;
end
$$;

select 'Calendar mutations require active membership and accessible event location' as result;
