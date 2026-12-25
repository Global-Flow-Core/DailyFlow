-- Structural regression test for sensitive Communication, Goals and Tasks RPCs.
do $$
declare
  v_expected text[] := array[
    'add_goal_team_member','archive_goal_team','assign_goal_to_member','assign_goal_to_team',
    'create_communication_direct_space','create_communication_poll','create_communication_space',
    'create_goal','create_goal_campaign','create_goal_team','create_task','mark_goal_notification_read',
    'moderate_communication_message_report','remove_goal_team_member','report_communication_message',
    'revoke_goal_assignment','revoke_goal_team_assignment','update_assigned_task','update_manual_goal_progress'
  ];
  v_count integer;
  v_missing text;
begin
  select count(*) into v_count
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname=any(v_expected)
    and p.prosecdef
    and position('private.has_active_auth_session()' in pg_get_functiondef(p.oid))>0
    and coalesce(array_to_string(p.proconfig,','),'') like '%search_path=%';
  if v_count<>cardinality(v_expected) then
    select string_agg(x.name,', ') into v_missing
    from unnest(v_expected) x(name)
    where not exists(
      select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname=x.name and p.prosecdef
        and position('private.has_active_auth_session()' in pg_get_functiondef(p.oid))>0
    );
    raise exception 'Expected % guarded RPCs, found %. Missing: %',cardinality(v_expected),v_count,v_missing;
  end if;
  if exists(
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname=any(v_expected)
      and has_function_privilege('anon',p.oid,'EXECUTE')
  ) then raise exception 'A targeted RPC is executable by anon'; end if;
  if has_function_privilege('anon','private.has_active_auth_session()','EXECUTE')
     or has_function_privilege('authenticated','private.has_active_auth_session()','EXECUTE')
  then raise exception 'Session validator must remain inaccessible to client roles'; end if;
end;
$$;
select 'Communication, Goals and Tasks active-session safeguards verified' as result;
