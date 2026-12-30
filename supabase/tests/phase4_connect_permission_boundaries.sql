-- Connect administration must require both Connect access and member-management rights.
do $$
declare v_create text; v_moderate text; v_policy text;
begin
  select pg_get_functiondef('public.create_communication_space(uuid,uuid,text,text,text,uuid[])'::regprocedure) into v_create;
  select pg_get_functiondef('public.moderate_communication_message_report(uuid,uuid,text)'::regprocedure) into v_moderate;
  select qual into v_policy from pg_policies where schemaname='public'
    and tablename='communication_message_reports' and policyname='communication_message_reports_moderator_read';
  if position('connect.read' in v_create)=0 or position('members.manage' in v_create)=0 then
    raise exception 'communication_space_creation_requires_connect_and_member_management';
  end if;
  if position('connect.read' in v_moderate)=0 or position('members.manage' in v_moderate)=0 then
    raise exception 'communication_moderation_requires_connect_and_member_management';
  end if;
  if v_policy is null or position('connect.read' in v_policy)=0 or position('members.manage' in v_policy)=0 then
    raise exception 'communication_reports_read_requires_connect_and_member_management';
  end if;
  if not (select prosecdef from pg_proc where oid='public.create_communication_space(uuid,uuid,text,text,text,uuid[])'::regprocedure)
     or not (select prosecdef from pg_proc where oid='public.moderate_communication_message_report(uuid,uuid,text)'::regprocedure)
     or has_function_privilege('anon','public.create_communication_space(uuid,uuid,text,text,text,uuid[])'::regprocedure,'EXECUTE')
     or has_function_privilege('anon','public.moderate_communication_message_report(uuid,uuid,text)'::regprocedure,'EXECUTE') then
    raise exception 'communication_admin_rpc_security_invalid';
  end if;
end $$;
select 'Phase 4 Connect permission boundaries verified' as result;
