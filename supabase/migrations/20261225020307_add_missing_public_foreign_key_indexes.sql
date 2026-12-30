-- Cover the 79 foreign keys reported by the Supabase Performance Advisor
-- on 2026-12-25. Existing indexes are retained; this only adds missing
-- full indexes on the child-side foreign-key columns.
--
-- This migration is applied to Staging only. Before a Production rollout,
-- review production table sizes and schedule a non-blocking index strategy.

do $$
declare
  v_fk record;
  v_columns_sql text;
  v_index_name text;
  v_target_count integer;
begin
  select count(*) into v_target_count
  from pg_constraint c
  join pg_class t on t.oid=c.conrelid
  join pg_namespace n on n.oid=t.relnamespace
  where c.contype='f'
    and n.nspname='public'
    and (t.relname,c.conname) in (
    ('activity_events','activity_events_actor_id_fkey'),
    ('activity_events','activity_events_location_fk'),
    ('calendar_events','calendar_event_location_org_fk'),
    ('calendar_events','calendar_events_created_by_fkey'),
    ('calendar_notifications','calendar_notifications_organization_id_fkey'),
    ('communication_message_receipts','communication_message_receipts_message_id_organization_id_fkey'),
    ('communication_message_receipts','communication_message_receipts_organization_id_fkey'),
    ('communication_message_receipts','communication_message_receipts_user_id_fkey'),
    ('communication_message_reports','communication_message_reports_message_id_organization_id_fkey'),
    ('communication_message_reports','communication_message_reports_reporter_id_fkey'),
    ('communication_message_reports','communication_message_reports_reviewed_by_fkey'),
    ('communication_messages','communication_messages_organization_id_fkey'),
    ('communication_messages','communication_messages_sender_id_fkey'),
    ('communication_messages','communication_messages_space_id_organization_id_fkey'),
    ('communication_notifications','communication_notifications_message_id_organization_id_fkey'),
    ('communication_notifications','communication_notifications_organization_id_fkey'),
    ('communication_notifications','communication_notifications_space_id_organization_id_fkey'),
    ('communication_poll_options','communication_poll_options_organization_id_fkey'),
    ('communication_poll_options','communication_poll_options_poll_id_organization_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_option_id_poll_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_organization_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_poll_id_organization_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_user_id_fkey'),
    ('communication_polls','communication_polls_created_by_fkey'),
    ('communication_polls','communication_polls_organization_id_fkey'),
    ('communication_polls','communication_polls_space_id_organization_id_fkey'),
    ('communication_space_members','communication_space_members_organization_id_fkey'),
    ('communication_space_members','communication_space_members_space_id_organization_id_fkey'),
    ('communication_spaces','communication_spaces_created_by_fkey'),
    ('communication_spaces','communication_spaces_location_id_organization_id_fkey'),
    ('customer_feedback','customer_feedback_location_id_organization_id_fkey'),
    ('dailyflow_product_feedback','dailyflow_product_feedback_submitted_by_fkey'),
    ('goal_assignment_events','goal_assignment_events_actor_user_id_fkey'),
    ('goal_assignments','goal_assignments_assigned_by_fkey'),
    ('goal_assignments','goal_assignments_goal_org_fk'),
    ('goal_assignments','goal_assignments_user_id_fkey'),
    ('goal_audit_events','goal_audit_events_actor_user_id_fkey'),
    ('goal_campaigns','goal_campaigns_created_by_fkey'),
    ('goal_campaigns','goal_campaigns_product_id_fkey'),
    ('goal_notifications','goal_notifications_location_fk'),
    ('goal_notifications','goal_notifications_recipient_id_fkey'),
    ('goal_performance_snapshots','goal_performance_snapshots_user_id_fkey'),
    ('goal_reward_events','goal_reward_events_location_fk'),
    ('goal_reward_events','goal_reward_events_recipient_id_fkey'),
    ('goal_team_assignment_members','goal_team_assignment_members_user_id_fkey'),
    ('goal_team_assignments','goal_team_assignments_assigned_by_fkey'),
    ('goal_team_assignments','goal_team_assignments_team_org_fk'),
    ('goal_team_members','goal_team_members_added_by_fkey'),
    ('goal_team_members','goal_team_members_team_org_fk'),
    ('goal_team_members','goal_team_members_user_id_fkey'),
    ('goal_team_reward_events','goal_team_reward_events_location_fk'),
    ('goal_teams','goal_teams_created_by_fkey'),
    ('goals','goals_created_by_fkey'),
    ('goals','goals_product_id_fkey'),
    ('inventory_stocktakes','inventory_stocktakes_created_by_fkey'),
    ('inventory_transfers','inventory_transfers_created_by_fkey'),
    ('inventory_transfers','inventory_transfers_product_same_org_fk'),
    ('invitation_locations','invitation_locations_location_id_organization_id_fkey'),
    ('organization_custom_roles','organization_custom_roles_created_by_fkey'),
    ('organization_member_permission_overrides','organization_member_permission_overrides_created_by_fkey'),
    ('organization_member_permission_overrides','organization_member_permission_overrides_member_id_fkey'),
    ('organization_member_permission_overrides','organization_member_permission_overrides_permission_id_fkey'),
    ('organization_members','organization_members_departed_by_fkey'),
    ('organization_promotion_locations','organization_promotion_locati_promotion_id_organization_id_fkey'),
    ('organization_promotion_locations','organization_promotion_locatio_location_id_organization_id_fkey'),
    ('organization_promotions','organization_promotions_created_by_fkey'),
    ('organization_role_permission_configs','organization_role_permission_configs_customized_by_fkey'),
    ('organization_role_permission_configs','organization_role_permission_configs_role_id_fkey'),
    ('organization_subscriptions','organization_subscriptions_plan_code_fkey'),
    ('platform_admins','platform_admins_granted_by_fkey'),
    ('platform_subscription_promotions','platform_subscription_promotions_created_by_fkey'),
    ('sale_return_items','sale_return_items_product_same_org_fk'),
    ('sale_return_items','sale_return_items_return_same_org_location_fk'),
    ('sale_return_items','sale_return_items_sale_item_id_fkey'),
    ('sale_returns','sale_returns_processed_by_fkey'),
    ('task_notifications','task_notifications_location_same_org_fk'),
    ('task_notifications','task_notifications_organization_id_fkey'),
    ('tasks','tasks_assigned_to_fkey'),
    ('tasks','tasks_created_by_fkey')
    );

  if v_target_count <> 79 then
    raise exception 'expected_79_foreign_key_targets_found_%', v_target_count;
  end if;

  for v_fk in
    select c.oid, c.conrelid, c.conkey, c.conname, n.nspname, t.relname
    from pg_constraint c
    join pg_class t on t.oid=c.conrelid
    join pg_namespace n on n.oid=t.relnamespace
    where c.contype='f'
      and n.nspname='public'
      and (t.relname,c.conname) in (
      ('activity_events','activity_events_actor_id_fkey'),
    ('activity_events','activity_events_location_fk'),
    ('calendar_events','calendar_event_location_org_fk'),
    ('calendar_events','calendar_events_created_by_fkey'),
    ('calendar_notifications','calendar_notifications_organization_id_fkey'),
    ('communication_message_receipts','communication_message_receipts_message_id_organization_id_fkey'),
    ('communication_message_receipts','communication_message_receipts_organization_id_fkey'),
    ('communication_message_receipts','communication_message_receipts_user_id_fkey'),
    ('communication_message_reports','communication_message_reports_message_id_organization_id_fkey'),
    ('communication_message_reports','communication_message_reports_reporter_id_fkey'),
    ('communication_message_reports','communication_message_reports_reviewed_by_fkey'),
    ('communication_messages','communication_messages_organization_id_fkey'),
    ('communication_messages','communication_messages_sender_id_fkey'),
    ('communication_messages','communication_messages_space_id_organization_id_fkey'),
    ('communication_notifications','communication_notifications_message_id_organization_id_fkey'),
    ('communication_notifications','communication_notifications_organization_id_fkey'),
    ('communication_notifications','communication_notifications_space_id_organization_id_fkey'),
    ('communication_poll_options','communication_poll_options_organization_id_fkey'),
    ('communication_poll_options','communication_poll_options_poll_id_organization_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_option_id_poll_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_organization_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_poll_id_organization_id_fkey'),
    ('communication_poll_votes','communication_poll_votes_user_id_fkey'),
    ('communication_polls','communication_polls_created_by_fkey'),
    ('communication_polls','communication_polls_organization_id_fkey'),
    ('communication_polls','communication_polls_space_id_organization_id_fkey'),
    ('communication_space_members','communication_space_members_organization_id_fkey'),
    ('communication_space_members','communication_space_members_space_id_organization_id_fkey'),
    ('communication_spaces','communication_spaces_created_by_fkey'),
    ('communication_spaces','communication_spaces_location_id_organization_id_fkey'),
    ('customer_feedback','customer_feedback_location_id_organization_id_fkey'),
    ('dailyflow_product_feedback','dailyflow_product_feedback_submitted_by_fkey'),
    ('goal_assignment_events','goal_assignment_events_actor_user_id_fkey'),
    ('goal_assignments','goal_assignments_assigned_by_fkey'),
    ('goal_assignments','goal_assignments_goal_org_fk'),
    ('goal_assignments','goal_assignments_user_id_fkey'),
    ('goal_audit_events','goal_audit_events_actor_user_id_fkey'),
    ('goal_campaigns','goal_campaigns_created_by_fkey'),
    ('goal_campaigns','goal_campaigns_product_id_fkey'),
    ('goal_notifications','goal_notifications_location_fk'),
    ('goal_notifications','goal_notifications_recipient_id_fkey'),
    ('goal_performance_snapshots','goal_performance_snapshots_user_id_fkey'),
    ('goal_reward_events','goal_reward_events_location_fk'),
    ('goal_reward_events','goal_reward_events_recipient_id_fkey'),
    ('goal_team_assignment_members','goal_team_assignment_members_user_id_fkey'),
    ('goal_team_assignments','goal_team_assignments_assigned_by_fkey'),
    ('goal_team_assignments','goal_team_assignments_team_org_fk'),
    ('goal_team_members','goal_team_members_added_by_fkey'),
    ('goal_team_members','goal_team_members_team_org_fk'),
    ('goal_team_members','goal_team_members_user_id_fkey'),
    ('goal_team_reward_events','goal_team_reward_events_location_fk'),
    ('goal_teams','goal_teams_created_by_fkey'),
    ('goals','goals_created_by_fkey'),
    ('goals','goals_product_id_fkey'),
    ('inventory_stocktakes','inventory_stocktakes_created_by_fkey'),
    ('inventory_transfers','inventory_transfers_created_by_fkey'),
    ('inventory_transfers','inventory_transfers_product_same_org_fk'),
    ('invitation_locations','invitation_locations_location_id_organization_id_fkey'),
    ('organization_custom_roles','organization_custom_roles_created_by_fkey'),
    ('organization_member_permission_overrides','organization_member_permission_overrides_created_by_fkey'),
    ('organization_member_permission_overrides','organization_member_permission_overrides_member_id_fkey'),
    ('organization_member_permission_overrides','organization_member_permission_overrides_permission_id_fkey'),
    ('organization_members','organization_members_departed_by_fkey'),
    ('organization_promotion_locations','organization_promotion_locati_promotion_id_organization_id_fkey'),
    ('organization_promotion_locations','organization_promotion_locatio_location_id_organization_id_fkey'),
    ('organization_promotions','organization_promotions_created_by_fkey'),
    ('organization_role_permission_configs','organization_role_permission_configs_customized_by_fkey'),
    ('organization_role_permission_configs','organization_role_permission_configs_role_id_fkey'),
    ('organization_subscriptions','organization_subscriptions_plan_code_fkey'),
    ('platform_admins','platform_admins_granted_by_fkey'),
    ('platform_subscription_promotions','platform_subscription_promotions_created_by_fkey'),
    ('sale_return_items','sale_return_items_product_same_org_fk'),
    ('sale_return_items','sale_return_items_return_same_org_location_fk'),
    ('sale_return_items','sale_return_items_sale_item_id_fkey'),
    ('sale_returns','sale_returns_processed_by_fkey'),
    ('task_notifications','task_notifications_location_same_org_fk'),
    ('task_notifications','task_notifications_organization_id_fkey'),
    ('tasks','tasks_assigned_to_fkey'),
    ('tasks','tasks_created_by_fkey')
      )
  loop
    select string_agg(format('%I',a.attname),', ' order by k.ord)
      into v_columns_sql
    from unnest(v_fk.conkey) with ordinality as k(attnum,ord)
    join pg_attribute a
      on a.attrelid=v_fk.conrelid
     and a.attnum=k.attnum;

    v_index_name := left('idx_' || v_fk.relname || '_' || v_fk.conname,54)
      || '_' || substr(md5(v_fk.nspname || '.' || v_fk.relname || '.' || v_fk.conname),1,8);

    if not exists (
      select 1
      from pg_index i
      where i.indrelid=v_fk.conrelid
        and i.indisvalid
        and i.indisready
        and i.indpred is null
        and i.indexprs is null
        and i.indnkeyatts >= cardinality(v_fk.conkey)
        and (
          select array_agg(k.attnum::smallint order by k.ord)
          from unnest(i.indkey::smallint[]) with ordinality as k(attnum,ord)
          where k.ord <= cardinality(v_fk.conkey)
        ) = v_fk.conkey
    ) then
      execute format(
        'create index if not exists %I on %I.%I (%s)',
        v_index_name,
        v_fk.nspname,
        v_fk.relname,
        v_columns_sql
      );
    end if;
  end loop;
end;
$$;
