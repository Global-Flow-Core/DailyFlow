do $migration$
declare
  v_signature constant text := 'public.terminate_organization_member(uuid,uuid,text,date,text)';
  v_definition text;
  v_updated_definition text;
begin
  if to_regprocedure(v_signature) is null then
    raise exception 'Expected sensitive RPC not found: %', v_signature;
  end if;

  select pg_get_functiondef(to_regprocedure(v_signature)) into v_definition;

  if position('private.has_active_auth_session()' in v_definition) = 0 then
    v_updated_definition := replace(
      v_definition,
      'begin' || chr(10),
      'begin' || chr(10) ||
      '  if not private.has_active_auth_session() then' || chr(10) ||
      '    raise exception ''active_auth_session_required'' using errcode = ''28000'';' || chr(10) ||
      '  end if;' || chr(10)
    );
    if v_updated_definition = v_definition then
      raise exception 'Could not inject session guard into %', v_signature;
    end if;
    execute v_updated_definition;
  end if;
end;
$migration$;
