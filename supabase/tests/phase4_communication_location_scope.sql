-- Communication space access must honor establishment membership and notification recipients.
do $$
declare
  v_helper text;
  v_read_policy text;
  v_update_policy text;
begin
  select pg_get_functiondef(p.oid) into v_helper
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and p.proname = 'is_communication_space_member'
    and pg_get_function_identity_arguments(p.oid) = 'p_space_id uuid, p_user_id uuid';

  if v_helper is null or v_helper not like '%can_access_location%' then
    raise exception 'communication_space_membership_missing_location_scope';
  end if;

  select qual into v_read_policy
  from pg_policies
  where schemaname = 'public'
    and tablename = 'communication_notifications'
    and policyname = 'communication_notifications_recipient_read'
    and cmd = 'SELECT';

  if v_read_policy is null
    or v_read_policy not like '%is_communication_space_member%'
    or v_read_policy not like '%recipient_id%'
    or v_read_policy not like '%active%' then
    raise exception 'communication_notification_read_policy_incomplete';
  end if;

  select qual || coalesce(with_check, '') into v_update_policy
  from pg_policies
  where schemaname = 'public'
    and tablename = 'communication_notifications'
    and policyname = 'communication_notifications_recipient_mark_read'
    and cmd = 'UPDATE';

  if v_update_policy is null
    or v_update_policy not like '%is_communication_space_member%'
    or v_update_policy not like '%recipient_id%'
    or v_update_policy not like '%active%' then
    raise exception 'communication_notification_update_policy_incomplete';
  end if;
end
$$;

select 'Communication spaces and notifications require establishment access' as result;
