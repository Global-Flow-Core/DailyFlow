-- Require a live Auth session for sensitive Communication, Goals and Tasks mutations.
-- Existing permission, membership, ownership and location checks remain unchanged.
do $migration$
declare
  v_target record;
  v_definition text;
  v_updated text;
  v_pos integer;
  v_expected text[] := array[
    'add_goal_team_member','archive_goal_team','assign_goal_to_member','assign_goal_to_team',
    'create_communication_direct_space','create_communication_poll','create_communication_space',
    'create_goal','create_goal_campaign','create_goal_team','create_task','mark_goal_notification_read',
    'moderate_communication_message_report','remove_goal_team_member','report_communication_message',
    'revoke_goal_assignment','revoke_goal_team_assignment','update_assigned_task','update_manual_goal_progress'
  ];
  v_total integer;
  v_changed integer := 0;
begin
  select count(*) into v_total from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname=any(v_expected) and p.prosecdef;
  if v_total<>cardinality(v_expected) then
    raise exception 'Expected exactly % public SECURITY DEFINER RPCs, found %',cardinality(v_expected),v_total;
  end if;
  for v_target in
    select p.oid,p.proname,l.lanname from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang
    where n.nspname='public' and p.proname=any(v_expected) and p.prosecdef
  loop
    if v_target.lanname<>'plpgsql' then raise exception 'Unexpected language for %',v_target.proname; end if;
    v_definition:=pg_get_functiondef(v_target.oid);
    if position('private.has_active_auth_session()' in v_definition)>0 then
      raise exception 'Unexpected pre-existing guard; review % before migration',v_target.proname;
    end if;
    v_pos:=strpos(lower(v_definition),E'\nbegin\n');
    if v_pos=0 then raise exception 'Could not locate function body BEGIN for %',v_target.proname; end if;
    v_updated:=substring(v_definition from 1 for v_pos+length(E'\nbegin\n')-1)
      || E'  IF NOT private.has_active_auth_session() THEN\n    RAISE EXCEPTION ''active_auth_session_required'' USING ERRCODE=''28000'';\n  END IF;\n'
      || substring(v_definition from v_pos+length(E'\nbegin\n'));
    execute v_updated;
    v_changed:=v_changed+1;
  end loop;
  if v_changed<>cardinality(v_expected) then raise exception 'Expected %, changed %',cardinality(v_expected),v_changed; end if;
end
$migration$;
