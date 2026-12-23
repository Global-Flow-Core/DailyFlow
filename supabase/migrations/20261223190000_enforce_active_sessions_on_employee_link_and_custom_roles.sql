do $migration$
declare
  v_signature text;
  v_oid oid;
  v_definition text;
  v_updated text;
  v_signatures text[] := array[
    'private.link_employee_account_internal(uuid,uuid,uuid)',
    'public.assign_organization_custom_role(uuid,uuid,uuid)',
    'public.save_organization_custom_role(uuid,uuid,text,text,text,uuid[])'
  ];
begin
  foreach v_signature in array v_signatures loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then
      raise exception 'required_function_missing: %', v_signature;
    end if;

    v_definition := pg_get_functiondef(v_oid);
    if position('private.has_active_auth_session()' in v_definition) > 0 then
      continue;
    end if;

    v_updated := regexp_replace(
      v_definition,
      E'\\mBEGIN\\M',
      E'BEGIN\n  if not private.has_active_auth_session() then\n    raise exception ''active_auth_session_required'' using errcode = ''28000'';\n  end if;\n',
      1,
      1,
      'i'
    );

    if v_updated = v_definition then
      raise exception 'could_not_insert_session_guard: %', v_signature;
    end if;

    execute v_updated;
  end loop;
end;
$migration$;