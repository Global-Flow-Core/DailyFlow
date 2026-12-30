-- Promotion must not carry employee-only custom permissions into another base role.
do $$
declare
  v_definition text;
  v_public regprocedure := 'public.promote_organization_member(uuid,uuid,uuid,text)'::regprocedure;
begin
  select pg_get_functiondef(v_public) into v_definition;

  if not (select prosecdef from pg_proc where oid=v_public)
     or not ((select proconfig from pg_proc where oid=v_public) @> array['search_path=""'])
     or has_function_privilege('anon',v_public,'EXECUTE')
     or not has_function_privilege('authenticated',v_public,'EXECUTE') then
    raise exception 'promotion_rpc_security_configuration_invalid';
  end if;

  if position('custom_role_id=case when v_new_role_code=''employee'' then custom_role_id else null end' in v_definition)=0 then
    raise exception 'promotion_must_clear_employee_custom_role_for_non_employee_roles';
  end if;

  if position('self_promotion_not_allowed' in v_definition)=0
     or position('v_new_role_code=''admin''' in v_definition)=0
     or position('v_new_role_code=''owner''' in v_definition)=0 then
    raise exception 'promotion_role_escalation_guards_missing';
  end if;
end
$$;

select 'Member promotion role boundaries and custom-role cleanup verified' as result;
