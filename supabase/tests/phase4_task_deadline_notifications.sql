-- Regression checks for task deadline notification isolation and scheduling.
do $$
declare v_rls boolean; v_def text; v_config text[];
begin
  select c.relrowsecurity into v_rls
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname='task_notifications';
  if v_rls is distinct from true then raise exception 'task_notifications_rls_missing'; end if;
  if not exists(select 1 from pg_policies where schemaname='public'
      and tablename='task_notifications' and policyname='task_notifications_read_own'
      and qual like '%recipient_id%' and qual like '%tasks.read%'
      and qual like '%can_access_location%') then
    raise exception 'task_notifications_read_scope_missing';
  end if;
  select p.proconfig,pg_get_functiondef(p.oid) into v_config,v_def
  from pg_proc p where p.oid='public.process_task_deadline_notifications()'::regprocedure;
  if position('task_due_soon' in v_def)=0 or position('task_overdue' in v_def)=0
     or not ('search_path=""'=any(v_config)) then
    raise exception 'task_deadline_worker_contract_missing';
  end if;
  if has_function_privilege('authenticated','public.process_task_deadline_notifications()','EXECUTE')
     or has_function_privilege('anon','public.process_task_deadline_notifications()','EXECUTE') then
    raise exception 'task_worker_exposed';
  end if;
end;
$$;
select 'DailyFlow task deadline notification boundaries verified' as result;