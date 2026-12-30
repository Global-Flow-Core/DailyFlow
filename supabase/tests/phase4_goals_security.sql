-- Read-only security assertions for DailyFlow company goals.
do $$
begin
  if not (select relrowsecurity from pg_class where oid='public.goals'::regclass) then
    raise exception 'goals_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goals','INSERT')
     or has_table_privilege('authenticated','public.goals','UPDATE')
     or has_table_privilege('authenticated','public.goals','DELETE') then
    raise exception 'direct_goal_writes_must_be_revoked';
  end if;
  if not has_table_privilege('authenticated','public.goals','SELECT') then
    raise exception 'goal_read_grant_missing';
  end if;
  if has_function_privilege('anon','public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date,uuid)','EXECUTE')
     or has_function_privilege('anon','public.update_manual_goal_progress(uuid,uuid,uuid,numeric)','EXECUTE') then
    raise exception 'anon_goal_rpc_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date,uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.update_manual_goal_progress(uuid,uuid,uuid,numeric)','EXECUTE') then
    raise exception 'authenticated_goal_rpc_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date,uuid)'::regprocedure,
    'public.update_manual_goal_progress(uuid,uuid,uuid,numeric)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'goal_rpc_security_configuration_invalid';
  end if;
  if not has_function_privilege('authenticated','public.get_goal_metric_progress(uuid,uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.get_goal_metric_progress(uuid,uuid,uuid)','EXECUTE') then
    raise exception 'goal_metric_rpc_grants_invalid';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.get_goal_metric_progress(uuid,uuid,uuid)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'goal_metric_rpc_security_configuration_invalid';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='product_id') then
    raise exception 'goal_product_reference_missing';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='goals'
      and policyname='goals_select_authorized' and qual like '%finance.read%' and qual like '%stock.read%') then
    raise exception 'goal_sensitive_metric_read_policy_missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_assignments'::regclass) then
    raise exception 'goal_assignments_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goal_assignments','INSERT')
     or has_table_privilege('authenticated','public.goal_assignments','UPDATE')
     or has_table_privilege('authenticated','public.goal_assignments','DELETE') then
    raise exception 'direct_goal_assignment_writes_must_be_revoked';
  end if;
  if has_function_privilege('anon','public.list_goal_members(uuid)','EXECUTE')
     or has_function_privilege('anon','public.assign_goal_to_member(uuid,uuid,uuid,uuid)','EXECUTE') then
    raise exception 'anon_goal_assignment_rpc_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.list_goal_members(uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.assign_goal_to_member(uuid,uuid,uuid,uuid)','EXECUTE') then
    raise exception 'authenticated_goal_assignment_rpc_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.list_goal_members(uuid)'::regprocedure,
    'public.assign_goal_to_member(uuid,uuid,uuid,uuid)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'goal_assignment_rpc_security_configuration_invalid';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_notifications'::regclass) then
    raise exception 'goal_notifications_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goal_notifications','INSERT')
     or has_table_privilege('authenticated','public.goal_notifications','UPDATE')
     or has_table_privilege('authenticated','public.goal_notifications','DELETE') then
    raise exception 'direct_goal_notification_writes_must_be_revoked';
  end if;
  if has_function_privilege('anon','public.mark_goal_notification_read(uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.mark_goal_notification_read(uuid)','EXECUTE') then
    raise exception 'goal_notification_read_rpc_grants_invalid';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.assign_goal_to_member(uuid,uuid,uuid,uuid)'::regprocedure,
    'public.mark_goal_notification_read(uuid)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'goal_notification_rpc_security_configuration_invalid';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_teams'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.goal_team_members'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.goal_team_assignments'::regclass) then
    raise exception 'goal_team_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goal_teams','INSERT')
     or has_table_privilege('authenticated','public.goal_team_members','INSERT')
     or has_table_privilege('authenticated','public.goal_team_assignments','INSERT') then
    raise exception 'direct_goal_team_writes_must_be_revoked';
  end if;
  if has_function_privilege('anon','public.create_goal_team(uuid,text,text)','EXECUTE')
     or has_function_privilege('anon','public.add_goal_team_member(uuid,uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.assign_goal_to_team(uuid,uuid,uuid,uuid)','EXECUTE') then
    raise exception 'anon_goal_team_rpc_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.create_goal_team(uuid,text,text)','EXECUTE')
     or not has_function_privilege('authenticated','public.add_goal_team_member(uuid,uuid,uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.assign_goal_to_team(uuid,uuid,uuid,uuid)','EXECUTE') then
    raise exception 'authenticated_goal_team_rpc_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.create_goal_team(uuid,text,text)'::regprocedure,
    'public.add_goal_team_member(uuid,uuid,uuid)'::regprocedure,
    'public.assign_goal_to_team(uuid,uuid,uuid,uuid)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 3 then
    raise exception 'goal_team_rpc_security_configuration_invalid';
  end if;
  if has_function_privilege('anon','public.process_goal_automated_notifications()','EXECUTE')
     or has_function_privilege('authenticated','public.process_goal_automated_notifications()','EXECUTE')
     or not has_function_privilege('service_role','public.process_goal_automated_notifications()','EXECUTE') then
    raise exception 'goal_automation_rpc_grants_invalid';
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.goal_notifications'::regclass
      and conname='goal_notifications_notification_type_check'
      and pg_get_constraintdef(oid) like '%goal_limit_exceeded%') then
    raise exception 'goal_limit_exceeded_notification_type_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.process_goal_automated_notifications()'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'goal_automation_function_security_configuration_invalid';
  end if;
  if not exists(select 1 from cron.job where jobname='dailyflow-goal-automated-notifications' and active) then
    raise exception 'goal_automation_schedule_missing';
  end if;
  if not exists(select 1 from pg_indexes where schemaname='public' and indexname='goal_notifications_once_per_type') then
    raise exception 'goal_notification_deduplication_index_missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_audit_events'::regclass) then
    raise exception 'goal_audit_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goal_audit_events','INSERT')
     or has_table_privilege('authenticated','public.goal_audit_events','UPDATE')
     or has_table_privilege('authenticated','public.goal_audit_events','DELETE')
     or has_table_privilege('anon','public.goal_audit_events','SELECT') then
    raise exception 'goal_audit_direct_access_invalid';
  end if;
  if has_function_privilege('anon','private.capture_goal_audit_event()','EXECUTE')
     or has_function_privilege('authenticated','private.capture_goal_audit_event()','EXECUTE') then
    raise exception 'goal_audit_trigger_function_must_not_be_callable';
  end if;
  if (select count(*) from pg_trigger where tgrelid='public.goals'::regclass and tgname in ('goals_audit_after_insert','goals_audit_after_update','goals_audit_after_delete') and not tgisinternal) <> 3 then
    raise exception 'goal_audit_triggers_missing';
  end if;
  if has_function_privilege('authenticated','private.member_has_permission(uuid,uuid,text)','EXECUTE')
     or has_function_privilege('anon','private.member_has_permission(uuid,uuid,text)','EXECUTE') then
    raise exception 'private_member_permission_helper_must_not_be_callable';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='goal_notifications'
      and policyname='goal_notifications_read_recipient' and qual like '%finance.read%' and qual like '%stock.read%') then
    raise exception 'goal_notification_domain_policy_missing';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='goal_audit_events'
      and policyname='goal_audit_events_read_authorized' and qual like '%finance.read%' and qual like '%stock.read%')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='goal_assignments'
      and policyname='goal_assignments_read_authorized' and qual like '%finance.read%' and qual like '%stock.read%')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='goal_team_assignments'
      and policyname='goal_team_assignments_read_authorized' and qual like '%finance.read%' and qual like '%stock.read%') then
    raise exception 'goal_sensitive_metadata_rls_missing';
  end if;
  if has_function_privilege('anon','public.remove_goal_team_member(uuid,uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.archive_goal_team(uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.get_goal_leaderboard(uuid,uuid,integer)','EXECUTE') then
    raise exception 'anon_goal_team_admin_rpc_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.remove_goal_team_member(uuid,uuid,uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.archive_goal_team(uuid,uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_leaderboard(uuid,uuid,integer)','EXECUTE') then
    raise exception 'authenticated_goal_team_admin_rpc_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.remove_goal_team_member(uuid,uuid,uuid)'::regprocedure,
    'public.archive_goal_team(uuid,uuid)'::regprocedure,
    'public.get_goal_leaderboard(uuid,uuid,integer)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 3 then
    raise exception 'goal_team_admin_rpc_security_configuration_invalid';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_campaigns'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.goal_campaign_locations'::regclass) then
    raise exception 'goal_campaign_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goal_campaigns','INSERT')
     or has_table_privilege('authenticated','public.goal_campaign_locations','INSERT')
     or has_table_privilege('authenticated','public.goal_campaign_locations','UPDATE')
     or has_table_privilege('authenticated','public.goal_campaign_locations','DELETE') then
    raise exception 'direct_goal_campaign_writes_must_be_revoked';
  end if;
  if has_function_privilege('anon','public.create_goal_campaign(uuid,text,text,text,numeric,text,date,date,uuid[],uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.create_goal_campaign(uuid,text,text,text,numeric,text,date,date,uuid[],uuid)','EXECUTE') then
    raise exception 'goal_campaign_rpc_grants_invalid';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.create_goal_campaign(uuid,text,text,text,numeric,text,date,date,uuid[],uuid)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'goal_campaign_rpc_security_configuration_invalid';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_assignment_events'::regclass) then
    raise exception 'goal_assignment_events_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goal_assignment_events','INSERT')
     or has_table_privilege('authenticated','public.goal_assignment_events','UPDATE')
     or has_table_privilege('authenticated','public.goal_assignment_events','DELETE')
     or has_table_privilege('anon','public.goal_assignment_events','SELECT') then
    raise exception 'goal_assignment_events_direct_access_invalid';
  end if;
  if has_function_privilege('anon','private.capture_goal_assignment_event()','EXECUTE')
     or has_function_privilege('authenticated','private.capture_goal_assignment_event()','EXECUTE') then
    raise exception 'goal_assignment_audit_trigger_function_must_not_be_callable';
  end if;
  if (select count(*) from pg_trigger where tgrelid in ('public.goal_assignments'::regclass,'public.goal_team_assignments'::regclass)
      and tgname in ('goal_assignments_audit_insert','goal_assignments_audit_delete','goal_team_assignments_audit_insert','goal_team_assignments_audit_delete')
      and not tgisinternal) <> 4 then
    raise exception 'goal_assignment_audit_triggers_missing';
  end if;
  if has_function_privilege('anon','public.revoke_goal_assignment(uuid,uuid,uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.revoke_goal_team_assignment(uuid,uuid,uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.get_goal_campaign_leaderboard(uuid,uuid,integer)','EXECUTE') then
    raise exception 'anon_goal_assignment_admin_rpc_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.revoke_goal_assignment(uuid,uuid,uuid,uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.revoke_goal_team_assignment(uuid,uuid,uuid,uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_campaign_leaderboard(uuid,uuid,integer)','EXECUTE') then
    raise exception 'authenticated_goal_assignment_admin_rpc_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.revoke_goal_assignment(uuid,uuid,uuid,uuid)'::regprocedure,
    'public.revoke_goal_team_assignment(uuid,uuid,uuid,uuid)'::regprocedure,
    'public.get_goal_campaign_leaderboard(uuid,uuid,integer)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 3 then
    raise exception 'goal_assignment_admin_rpc_security_configuration_invalid';
  end if;
  if position('read_at=null' in pg_get_functiondef('public.assign_goal_to_member(uuid,uuid,uuid,uuid)'::regprocedure))=0
     or position('read_at=null' in pg_get_functiondef('public.assign_goal_to_team(uuid,uuid,uuid,uuid)'::regprocedure))=0 then
    raise exception 'goal_reattribution_notifications_must_be_reopened';
  end if;
  if has_function_privilege('anon','public.get_organization_goal_leaderboard(uuid,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_organization_goal_leaderboard(uuid,integer)','EXECUTE') then
    raise exception 'organization_goal_leaderboard_rpc_grants_invalid';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.get_organization_goal_leaderboard(uuid,integer)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'organization_goal_leaderboard_rpc_security_configuration_invalid';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_team_assignment_members'::regclass) then
    raise exception 'goal_team_assignment_members_rls_not_enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='goal_team_assignment_members' and policyname='goal_team_assignment_members_deny_client_read' and qual='false' and roles @> array['authenticated']::name[]) then
    raise exception 'goal_team_assignment_snapshot_deny_policy_missing';
  end if;
  if has_table_privilege('authenticated','public.goal_team_assignment_members','SELECT')
     or has_table_privilege('authenticated','public.goal_team_assignment_members','INSERT')
     or has_table_privilege('authenticated','public.goal_team_assignment_members','UPDATE')
     or has_table_privilege('authenticated','public.goal_team_assignment_members','DELETE')
     or has_table_privilege('anon','public.goal_team_assignment_members','SELECT') then
    raise exception 'goal_team_assignment_members_direct_access_must_be_revoked';
  end if;
  if has_function_privilege('anon','private.snapshot_goal_team_assignment_members()','EXECUTE')
     or has_function_privilege('authenticated','private.snapshot_goal_team_assignment_members()','EXECUTE') then
    raise exception 'goal_team_assignment_snapshot_trigger_function_must_not_be_callable';
  end if;
  if (select count(*) from pg_trigger where tgrelid='public.goal_team_assignments'::regclass
      and tgname='goal_team_assignment_members_snapshot' and not tgisinternal) <> 1 then
    raise exception 'goal_team_assignment_snapshot_trigger_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.get_goal_leaderboard(uuid,uuid,integer)'::regprocedure,
    'public.get_goal_campaign_leaderboard(uuid,uuid,integer)'::regprocedure,
    'public.get_organization_goal_leaderboard(uuid,integer)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 3 then
    raise exception 'historical_goal_leaderboard_security_configuration_invalid';
  end if;
  if has_function_privilege('anon','private.member_can_access_location(uuid,uuid,uuid)','EXECUTE')
     or has_function_privilege('authenticated','private.member_can_access_location(uuid,uuid,uuid)','EXECUTE') then
    raise exception 'private_member_location_helper_must_not_be_callable';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.assign_goal_to_member(uuid,uuid,uuid,uuid)'::regprocedure,
    'public.assign_goal_to_team(uuid,uuid,uuid,uuid)'::regprocedure,
    'public.add_goal_team_member(uuid,uuid,uuid)'::regprocedure,
    'public.get_goal_campaign_leaderboard(uuid,uuid,integer)'::regprocedure,
    'public.get_organization_goal_leaderboard(uuid,integer)'::regprocedure,
    'public.get_goal_leaderboard(uuid,uuid,integer)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 6 then
    raise exception 'goal_location_aware_rpc_security_configuration_invalid';
  end if;
  if has_function_privilege('anon','public.get_goal_leaderboard_period(uuid,uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('anon','public.get_organization_goal_leaderboard_period(uuid,date,date,integer)','EXECUTE') then
    raise exception 'anon_period_goal_leaderboard_execution_must_be_revoked';
  end if;
  if not has_function_privilege('authenticated','public.get_goal_leaderboard_period(uuid,uuid,date,date,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_organization_goal_leaderboard_period(uuid,date,date,integer)','EXECUTE') then
    raise exception 'authenticated_period_goal_leaderboard_grants_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid in (
    'public.get_goal_leaderboard_period(uuid,uuid,date,date,integer)'::regprocedure,
    'public.get_organization_goal_leaderboard_period(uuid,date,date,integer)'::regprocedure
  ) and p.prosecdef and p.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'period_goal_leaderboard_security_configuration_invalid';
  end if;
  if position('ga.created_at' in pg_get_functiondef('public.get_goal_leaderboard_period(uuid,uuid,date,date,integer)'::regprocedure))=0
     or position('ta.created_at' in pg_get_functiondef('public.get_goal_leaderboard_period(uuid,uuid,date,date,integer)'::regprocedure))=0
     or position('ga.created_at' in pg_get_functiondef('public.get_organization_goal_leaderboard_period(uuid,date,date,integer)'::regprocedure))=0
     or position('ta.created_at' in pg_get_functiondef('public.get_organization_goal_leaderboard_period(uuid,date,date,integer)'::regprocedure))=0 then
    raise exception 'period_goal_leaderboard_assignment_date_filters_missing';
  end if;
  if position('tm.organization_id' in pg_get_functiondef('public.get_goal_campaign_leaderboard(uuid,uuid,integer)'::regprocedure))>0
     or position('ta.organization_id' in pg_get_functiondef('public.get_goal_campaign_leaderboard(uuid,uuid,integer)'::regprocedure))=0 then
    raise exception 'campaign_goal_leaderboard_team_snapshot_join_invalid';
  end if;
  if position('tm.organization_id' in pg_get_functiondef('public.get_goal_leaderboard(uuid,uuid,integer)'::regprocedure))>0
     or position('ta.organization_id' in pg_get_functiondef('public.get_goal_leaderboard(uuid,uuid,integer)'::regprocedure))=0 then
    raise exception 'location_goal_leaderboard_team_snapshot_join_invalid';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_performance_snapshots'::regclass) then
    raise exception 'goal_performance_snapshots_rls_not_enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='goal_performance_snapshots'
    and policyname='goal_performance_snapshots_deny_client_read' and qual='false'
    and roles @> array['authenticated']::name[]) then
    raise exception 'goal_performance_snapshots_deny_policy_missing';
  end if;
  if has_table_privilege('authenticated','public.goal_performance_snapshots','SELECT')
     or has_table_privilege('authenticated','public.goal_performance_snapshots','INSERT')
     or has_table_privilege('authenticated','public.goal_performance_snapshots','UPDATE')
     or has_table_privilege('authenticated','public.goal_performance_snapshots','DELETE')
     or has_table_privilege('anon','public.goal_performance_snapshots','SELECT') then
    raise exception 'goal_performance_snapshots_direct_access_must_be_revoked';
  end if;
  if has_function_privilege('anon','private.capture_goal_performance_snapshots()','EXECUTE')
     or has_function_privilege('authenticated','private.capture_goal_performance_snapshots()','EXECUTE') then
    raise exception 'goal_performance_snapshot_capture_must_be_service_only';
  end if;
  if has_function_privilege('anon','public.get_goal_performance_history(uuid,uuid,uuid,date,date)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_performance_history(uuid,uuid,uuid,date,date)','EXECUTE') then
    raise exception 'goal_performance_history_rpc_grants_invalid';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.get_goal_performance_history(uuid,uuid,uuid,date,date)'::regprocedure
    and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'goal_performance_history_public_wrapper_must_be_definer';
  end if;
  if (select count(*) from pg_proc p where p.oid='private.get_goal_performance_history_internal(uuid,uuid,uuid,date,date)'::regprocedure
    and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'goal_performance_history_private_helper_security_invalid';
  end if;
  if has_function_privilege('anon','private.get_goal_performance_history_internal(uuid,uuid,uuid,date,date)','EXECUTE')
     or has_function_privilege('authenticated','private.get_goal_performance_history_internal(uuid,uuid,uuid,date,date)','EXECUTE') then
    raise exception 'goal_performance_history_private_helper_must_not_be_directly_executable';
  end if;
  if exists(select 1 from pg_constraint where conrelid='public.goal_performance_snapshots'::regclass
    and conname='goal_performance_snapshots_goal_fk') then
    raise exception 'goal_performance_history_must_survive_goal_deletion';
  end if;
  if not exists(select 1 from cron.job where jobname='dailyflow-goal-performance-snapshots'
    and schedule='15 * * * *') then
    raise exception 'goal_performance_snapshot_cron_missing_or_invalid';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.get_goal_team_performance_period(uuid,uuid,date,date,integer)'::regprocedure
    and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'team_performance_public_wrapper_must_be_definer';
  end if;
  if (select count(*) from pg_proc p where p.oid='private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer)'::regprocedure
    and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'team_performance_private_helper_security_invalid';
  end if;
  if has_function_privilege('anon','public.get_goal_team_performance_period(uuid,uuid,date,date,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_team_performance_period(uuid,uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('anon','private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('authenticated','private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer)','EXECUTE') then
    raise exception 'team_performance_rpc_grants_invalid';
  end if;
  if position('ta.created_at' in pg_get_functiondef('private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer)'::regprocedure))=0
     or position('goal_team_assignment_members' in pg_get_functiondef('private.get_goal_team_performance_period_internal(uuid,uuid,date,date,integer)'::regprocedure))=0 then
    raise exception 'team_performance_period_or_roster_snapshot_filter_missing';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.get_goal_location_comparison_period(uuid,date,date)'::regprocedure
    and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'location_comparison_public_wrapper_must_be_definer';
  end if;
  if (select count(*) from pg_proc p where p.oid='private.get_goal_location_comparison_period_internal(uuid,date,date)'::regprocedure
    and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'location_comparison_private_helper_security_invalid';
  end if;
  if has_function_privilege('anon','public.get_goal_location_comparison_period(uuid,date,date)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_location_comparison_period(uuid,date,date)','EXECUTE')
     or has_function_privilege('anon','private.get_goal_location_comparison_period_internal(uuid,date,date)','EXECUTE')
     or has_function_privilege('authenticated','private.get_goal_location_comparison_period_internal(uuid,date,date)','EXECUTE') then
    raise exception 'location_comparison_rpc_grants_invalid';
  end if;
  if position('private.can_access_location' in pg_get_functiondef('private.get_goal_location_comparison_period_internal(uuid,date,date)'::regprocedure))=0
     or position('member_has_permission' in pg_get_functiondef('private.get_goal_location_comparison_period_internal(uuid,date,date)'::regprocedure))=0 then
    raise exception 'location_comparison_access_or_domain_permission_filters_missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_reward_events'::regclass) then
    raise exception 'goal_reward_events_rls_not_enabled';
  end if;
  if has_table_privilege('authenticated','public.goal_reward_events','INSERT')
     or has_table_privilege('authenticated','public.goal_reward_events','UPDATE')
     or has_table_privilege('authenticated','public.goal_reward_events','DELETE')
     or has_table_privilege('anon','public.goal_reward_events','SELECT') then
    raise exception 'goal_reward_events_direct_access_must_be_revoked';
  end if;
  if (select count(*) from pg_proc p where p.oid='private.award_goal_completion_rewards()'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'goal_reward_trigger_function_security_invalid';
  end if;
  if has_function_privilege('anon','private.award_goal_completion_rewards()','EXECUTE')
     or has_function_privilege('authenticated','private.award_goal_completion_rewards()','EXECUTE') then
    raise exception 'goal_reward_trigger_function_must_be_private';
  end if;
  if not exists(select 1 from pg_trigger where tgrelid='public.goals'::regclass
    and tgname='goal_completion_rewards' and not tgisinternal) then
    raise exception 'goal_completion_reward_trigger_missing';
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.goal_reward_events'::regclass
    and conname='goal_reward_events_once') then
    raise exception 'goal_reward_events_deduplication_missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.goal_team_reward_events'::regclass) then
    raise exception 'goal_team_reward_events_rls_not_enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public'
    and tablename='goal_team_reward_events' and policyname='goal_team_reward_events_explicit_deny'
    and qual='false' and with_check='false') then
    raise exception 'goal_team_reward_events_explicit_deny_policy_missing';
  end if;
  if has_table_privilege('authenticated','public.goal_team_reward_events','SELECT')
     or has_table_privilege('authenticated','public.goal_team_reward_events','INSERT')
     or has_table_privilege('anon','public.goal_team_reward_events','SELECT') then
    raise exception 'goal_team_reward_events_direct_access_must_be_revoked';
  end if;
  if (select count(*) from pg_proc p where p.oid='public.get_goal_reward_leaderboard(uuid,date,date,integer)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1
     or (select count(*) from pg_proc p where p.oid='public.get_goal_team_reward_leaderboard(uuid,date,date,integer)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1
     or (select count(*) from pg_proc p where p.oid='private.get_goal_reward_leaderboard_internal(uuid,date,date,integer)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1
     or (select count(*) from pg_proc p where p.oid='private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer)'::regprocedure
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'goal_reward_leaderboard_rpc_security_invalid';
  end if;
  if has_function_privilege('anon','public.get_goal_reward_leaderboard(uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('anon','public.get_goal_team_reward_leaderboard(uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('anon','private.get_goal_reward_leaderboard_internal(uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('anon','private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_reward_leaderboard(uuid,date,date,integer)','EXECUTE')
     or not has_function_privilege('authenticated','public.get_goal_team_reward_leaderboard(uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('authenticated','private.get_goal_reward_leaderboard_internal(uuid,date,date,integer)','EXECUTE')
     or has_function_privilege('authenticated','private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer)','EXECUTE') then
    raise exception 'goal_reward_leaderboard_rpc_grants_invalid';
  end if;
  if position('get_goal_reward_leaderboard_internal' in pg_get_functiondef('public.get_goal_reward_leaderboard(uuid,date,date,integer)'::regprocedure))=0
     or position('private.has_permission' in pg_get_functiondef('private.get_goal_reward_leaderboard_internal(uuid,date,date,integer)'::regprocedure))=0
     or position('private.can_access_location' in pg_get_functiondef('private.get_goal_reward_leaderboard_internal(uuid,date,date,integer)'::regprocedure))=0
     or position('get_goal_team_reward_leaderboard_internal' in pg_get_functiondef('public.get_goal_team_reward_leaderboard(uuid,date,date,integer)'::regprocedure))=0
     or position('private.has_permission' in pg_get_functiondef('private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer)'::regprocedure))=0
     or position('private.can_access_location' in pg_get_functiondef('private.get_goal_team_reward_leaderboard_internal(uuid,date,date,integer)'::regprocedure))=0 then
    raise exception 'goal_reward_leaderboard_permission_or_location_scope_missing';
  end if;
  if exists(select 1 from pg_constraint where conrelid='public.goal_team_reward_events'::regclass
    and conname in ('goal_team_reward_events_team_assignment_id_fkey','goal_team_reward_events_team_id_fkey')) then
    raise exception 'goal_team_reward_history_must_not_depend_on_mutable_team_rows';
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.goal_team_reward_events'::regclass
    and conname='goal_team_reward_events_once') then
    raise exception 'goal_team_reward_events_deduplication_missing';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.goal_notifications'::regclass
      and conname='goal_notifications_notification_type_check'
      and pg_get_constraintdef(oid) like '%goal_team_risk%'
  ) then
    raise exception 'goal_team_risk_notification_type_missing';
  end if;
  if (select count(*) from pg_proc p
      where p.oid='private.process_goal_team_risk_notifications()'::regprocedure
        and p.prosecdef and p.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'team_goal_risk_processor_security_invalid';
  end if;
  if has_function_privilege('anon','private.process_goal_team_risk_notifications()','EXECUTE')
     or has_function_privilege('authenticated','private.process_goal_team_risk_notifications()','EXECUTE')
     or not has_function_privilege('service_role','private.process_goal_team_risk_notifications()','EXECUTE') then
    raise exception 'team_goal_risk_processor_grants_invalid';
  end if;
  if not exists(select 1 from cron.job where jobname='dailyflow-team-goal-risk-notifications'
    and schedule='15 * * * *'
    and command like '%private.process_goal_team_risk_notifications%') then
    raise exception 'team_goal_risk_notification_cron_missing_or_invalid';
  end if;
  if not exists(select 1 from pg_indexes where schemaname='public'
    and indexname='goal_notifications_once_per_type') then
    raise exception 'goal_notification_deduplication_index_missing';
  end if;
  if not exists(select 1 from public.permissions where code='goals.read')
     or not exists(select 1 from public.permissions where code='goals.manage') then
    raise exception 'goal_permissions_missing';
  end if;
end
$$;
select 'Phase 4 goals RLS and RPC grants verified' as result;
