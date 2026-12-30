create or replace function private.capture_access_control_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row jsonb;
  v_org_id uuid;
  v_entity_id uuid;
  v_actor_id uuid;
  v_event text;
  v_summary text;
  v_details jsonb;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_org_id := nullif(v_row->>'organization_id','')::uuid;
  v_entity_id := coalesce(
    nullif(v_row->>'member_id','')::uuid,
    nullif(v_row->>'custom_role_id','')::uuid,
    nullif(v_row->>'role_id','')::uuid,
    nullif(v_row->>'id','')::uuid
  );
  v_actor_id := (select auth.uid());
  v_event := lower(tg_table_name || '.' || tg_op);
  v_summary := case
    when tg_table_name = 'member_locations' then 'Affectation d’établissement modifiée'
    when tg_table_name = 'organization_member_permission_overrides' then 'Permissions individuelles modifiées'
    when tg_table_name = 'organization_role_permissions' then 'Permissions d’un rôle modifiées'
    when tg_table_name = 'organization_custom_role_permissions' then 'Permissions d’un grade personnalisé modifiées'
    when tg_table_name = 'organization_custom_roles' then 'Grade personnalisé modifié ou archivé'
    when tg_table_name = 'organization_role_permission_configs' then 'Configuration des permissions d’un rôle modifiée'
    else 'Paramètres d’accès modifiés'
  end;
  v_details := jsonb_strip_nulls(jsonb_build_object(
    'operation', tg_op, 'member_id', v_row->>'member_id',
    'location_id', v_row->>'location_id', 'role_id', v_row->>'role_id',
    'custom_role_id', v_row->>'custom_role_id',
    'permission_id', v_row->>'permission_id', 'effect', v_row->>'effect',
    'is_active', v_row->>'is_active'
  ));
  if v_org_id is not null then
    insert into public.activity_events(
      organization_id, actor_id, event_type, entity_type, entity_id,
      summary, visibility, details
    ) values (
      v_org_id, v_actor_id, v_event, tg_table_name, v_entity_id,
      v_summary, 'management', coalesce(v_details,'{}'::jsonb)
    );
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

drop trigger if exists activity_capture_member_locations on public.member_locations;
create trigger activity_capture_member_locations after insert or update or delete on public.member_locations for each row execute function private.capture_access_control_activity();
drop trigger if exists activity_capture_member_permission_overrides on public.organization_member_permission_overrides;
create trigger activity_capture_member_permission_overrides after insert or update or delete on public.organization_member_permission_overrides for each row execute function private.capture_access_control_activity();
drop trigger if exists activity_capture_role_permissions on public.organization_role_permissions;
create trigger activity_capture_role_permissions after insert or update or delete on public.organization_role_permissions for each row execute function private.capture_access_control_activity();
drop trigger if exists activity_capture_custom_role_permissions on public.organization_custom_role_permissions;
create trigger activity_capture_custom_role_permissions after insert or update or delete on public.organization_custom_role_permissions for each row execute function private.capture_access_control_activity();
drop trigger if exists activity_capture_custom_roles on public.organization_custom_roles;
create trigger activity_capture_custom_roles after insert or update or delete on public.organization_custom_roles for each row execute function private.capture_access_control_activity();
drop trigger if exists activity_capture_role_permission_configs on public.organization_role_permission_configs;
create trigger activity_capture_role_permission_configs after insert or update or delete on public.organization_role_permission_configs for each row execute function private.capture_access_control_activity();