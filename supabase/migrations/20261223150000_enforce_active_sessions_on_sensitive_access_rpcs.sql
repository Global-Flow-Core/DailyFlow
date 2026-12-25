create or replace function private.has_active_auth_session()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_session_id_text text;
  v_session_id uuid;
begin
  v_user_id := (select auth.uid());
  v_session_id_text := (select auth.jwt())->>'session_id';

  if v_user_id is null
     or v_session_id_text is null
     or v_session_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_session_id := v_session_id_text::uuid;

  return exists (
    select 1
    from auth.sessions s
    where s.id = v_session_id
      and s.user_id = v_user_id
      and (s.not_after is null or s.not_after > now())
  );
end;
$function$;

revoke all on function private.has_active_auth_session() from public;
revoke all on function private.has_active_auth_session() from anon;
revoke all on function private.has_active_auth_session() from authenticated;

do $migration$
declare
  v_signature text;
  v_definition text;
  v_updated_definition text;
  v_signatures text[] := array[
    'public.archive_organization_custom_role(uuid,uuid)',
    'public.promote_organization_member(uuid,uuid,uuid,text)',
    'public.remove_member_location_assignment(uuid,uuid,uuid)',
    'public.save_organization_member_permission_overrides(uuid,uuid,uuid[],uuid[])',
    'public.save_organization_role_permissions(uuid,uuid,uuid[])',
    'public.terminate_employee(uuid,uuid,text,date,text)'
  ];
begin
  foreach v_signature in array v_signatures loop
    if to_regprocedure(v_signature) is null then
      raise exception 'Expected sensitive RPC not found: %', v_signature;
    end if;

    select pg_get_functiondef(to_regprocedure(v_signature))
      into v_definition;

    if position('private.has_active_auth_session()' in v_definition) > 0 then
      continue;
    end if;

    v_updated_definition := replace(
      v_definition,
      E'\nbegin\n',
      E'\nbegin\n  if not private.has_active_auth_session() then\n    raise exception ''active_auth_session_required'' using errcode = ''28000'';\n  end if;\n'
    );

    if v_updated_definition = v_definition then
      raise exception 'Could not inject session guard into %', v_signature;
    end if;

    execute v_updated_definition;
  end loop;
end;
$migration$;
