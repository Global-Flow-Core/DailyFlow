-- Immutable audit history for goal creation and progress/status changes.
begin;

create table public.goal_audit_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 location_id uuid not null,
 goal_id uuid not null,
 actor_user_id uuid references auth.users(id) on delete set null,
 event_type text not null check(event_type in ('created','progress_updated','status_changed','goal_updated','deleted')),
 old_values jsonb,
 new_values jsonb,
 created_at timestamptz not null default now(),
 constraint goal_audit_events_location_fk foreign key(organization_id,location_id)
  references public.locations(organization_id,id) on delete cascade
);
create index goal_audit_events_goal_created_idx
 on public.goal_audit_events(organization_id,location_id,goal_id,created_at desc);
alter table public.goal_audit_events enable row level security;
create policy goal_audit_events_read_authorized on public.goal_audit_events
 for select to authenticated
 using(private.has_permission(organization_id,'goals.read') and private.can_access_location(location_id));
revoke all on public.goal_audit_events from public,anon,authenticated;
grant select on public.goal_audit_events to authenticated;

create or replace function private.capture_goal_audit_event()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare
 v_old jsonb;
 v_new jsonb;
 v_event text;
begin
 if tg_op='INSERT' then
  v_new := jsonb_build_object(
   'title',new.title,'description',new.description,'goal_type',new.goal_type,
   'target_value',new.target_value,'current_value',new.current_value,
   'unit_label',new.unit_label,'starts_on',new.starts_on,'due_on',new.due_on,'status',new.status
  );
  insert into public.goal_audit_events(organization_id,location_id,goal_id,actor_user_id,event_type,new_values)
  values(new.organization_id,new.location_id,new.id,(select auth.uid()),'created',v_new);
  return new;
 elsif tg_op='DELETE' then
  v_old := jsonb_build_object(
   'title',old.title,'description',old.description,'goal_type',old.goal_type,
   'target_value',old.target_value,'current_value',old.current_value,
   'unit_label',old.unit_label,'starts_on',old.starts_on,'due_on',old.due_on,'status',old.status
  );
  insert into public.goal_audit_events(organization_id,location_id,goal_id,actor_user_id,event_type,old_values)
  values(old.organization_id,old.location_id,old.id,(select auth.uid()),'deleted',v_old);
  return old;
 else
  v_old := jsonb_build_object(
   'title',old.title,'description',old.description,'goal_type',old.goal_type,
   'target_value',old.target_value,'current_value',old.current_value,
   'unit_label',old.unit_label,'starts_on',old.starts_on,'due_on',old.due_on,'status',old.status
  );
  v_new := jsonb_build_object(
   'title',new.title,'description',new.description,'goal_type',new.goal_type,
   'target_value',new.target_value,'current_value',new.current_value,
   'unit_label',new.unit_label,'starts_on',new.starts_on,'due_on',new.due_on,'status',new.status
  );
  if v_old is distinct from v_new then
   if old.status is distinct from new.status then v_event := 'status_changed';
   elsif old.current_value is distinct from new.current_value then v_event := 'progress_updated';
   else v_event := 'goal_updated'; end if;
   insert into public.goal_audit_events(organization_id,location_id,goal_id,actor_user_id,event_type,old_values,new_values)
   values(new.organization_id,new.location_id,new.id,(select auth.uid()),v_event,v_old,v_new);
  end if;
  return new;
 end if;
end;
$function$;

revoke all on function private.capture_goal_audit_event() from public,anon,authenticated;
drop trigger if exists goals_audit_after_insert on public.goals;
drop trigger if exists goals_audit_after_update on public.goals;
drop trigger if exists goals_audit_after_delete on public.goals;
create trigger goals_audit_after_insert after insert on public.goals
 for each row execute function private.capture_goal_audit_event();
create trigger goals_audit_after_update after update on public.goals
 for each row execute function private.capture_goal_audit_event();
create trigger goals_audit_after_delete after delete on public.goals
 for each row execute function private.capture_goal_audit_event();

commit;
