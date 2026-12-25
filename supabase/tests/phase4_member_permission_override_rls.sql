-- Ensure the database permission resolver includes per-member grants and denials.
do $$
declare
  v_definition text;
  v_deny_position integer;
  v_grant_position integer;
begin
  select pg_get_functiondef('private.has_permission(uuid,text)'::regprocedure)
    into v_definition;

  if position('organization_member_permission_overrides' in v_definition) = 0 then
    raise exception 'permission_resolver_missing_member_overrides';
  end if;
  v_deny_position := position('o.effect=''deny''' in v_definition);
  v_grant_position := position('o.effect=''grant''' in v_definition);
  if v_deny_position = 0 then
    raise exception 'permission_resolver_missing_member_denials';
  end if;
  if v_grant_position = 0 then
    raise exception 'permission_resolver_missing_member_grants';
  end if;
  if v_deny_position >= v_grant_position then
    raise exception 'member_denials_must_precede_grants';
  end if;
  if position('organization_role_permissions' in v_definition) = 0
     or position('public.role_permissions' in v_definition) = 0 then
    raise exception 'permission_resolver_missing_role_baseline';
  end if;

  if private.has_permission('00000000-0000-0000-0000-000000000001'::uuid,'permissions.manage') then
    raise exception 'permission_resolver_grants_unknown_organization';
  end if;
end
$$;
select 'Database permission resolver applies member overrides before role permissions; denials take precedence' as result;
