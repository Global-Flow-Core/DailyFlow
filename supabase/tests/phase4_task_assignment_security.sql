-- Regression checks for the DailyFlow task assignment security boundary.
do $$
declare
  v_rls boolean;
  v_policy text;
  v_create_config text[];
  v_update_config text[];
  v_create_def text;
  v_update_def text;
begin
  select c.relrowsecurity into v_rls
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname='tasks';
  if v_rls is distinct from true then
    raise exception 'tasks_rls_not_enabled';
  end if;

  select qual into v_policy
  from pg_policies
  where schemaname='public' and tablename='tasks' and policyname='tasks_read_authorized';
  if v_policy is null
     or position('tasks.read' in v_policy)=0
     or position('tasks.manage' in v_policy)=0
     or position('assigned_to' in v_policy)=0
     or position('can_access_location' in v_policy)=0 then
    raise exception 'tasks_read_policy_missing_scope';
  end if;

  select p.proconfig, pg_get_functiondef(p.oid)
    into v_create_config, v_create_def
  from pg_proc p
  where p.oid='public.create_task(uuid,uuid,text,text,text,timestamp with time zone,uuid)'::regprocedure;
  if position('tasks.manage' in v_create_def)=0
     or position('assignee_not_active' in v_create_def)=0
     or position('assignee_location_forbidden' in v_create_def)=0
     or position('member_locations' in v_create_def)=0
     or not ('search_path=""'=any(v_create_config)) then
    raise exception 'create_task_security_contract_missing';
  end if;

  select p.proconfig, pg_get_functiondef(p.oid)
    into v_update_config, v_update_def
  from pg_proc p
  where p.oid='public.update_assigned_task(uuid,text,smallint)'::regprocedure;
  if position('tasks.update_assigned' in v_update_def)=0
     or position('assigned_to' in v_update_def)=0
     or position('can_access_location' in v_update_def)=0
     or not ('search_path=""'=any(v_update_config)) then
    raise exception 'update_assigned_task_security_contract_missing';
  end if;

  if has_function_privilege('anon','public.create_task(uuid,uuid,text,text,text,timestamp with time zone,uuid)','EXECUTE')
     or has_function_privilege('anon','public.update_assigned_task(uuid,text,smallint)','EXECUTE') then
    raise exception 'anonymous_task_rpc_execute_granted';
  end if;

  if not exists (select 1 from public.permissions where code='tasks.read')
     or not exists (select 1 from public.permissions where code='tasks.manage')
     or not exists (select 1 from public.permissions where code='tasks.update_assigned') then
    raise exception 'task_permissions_missing';
  end if;
end;
$$;

select 'DailyFlow task assignment security boundaries verified' as result;