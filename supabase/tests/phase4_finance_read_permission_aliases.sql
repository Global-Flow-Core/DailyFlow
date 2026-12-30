-- The singular and plural finance read codes must resolve to one grant.
do $$
declare v_has text; v_member_has text; v_legacy_id uuid; v_canonical_id uuid;
begin
  select pg_get_functiondef('private.has_permission(uuid,text)'::regprocedure) into v_has;
  select pg_get_functiondef('private.member_has_permission(uuid,uuid,text)'::regprocedure) into v_member_has;
  select id into v_legacy_id from public.permissions where code='finance.read';
  select id into v_canonical_id from public.permissions where code='finances.read';
  if v_legacy_id is null or v_canonical_id is null then
    raise exception 'finance_read_permission_alias_catalog_missing';
  end if;
  if position('finance.read' in v_has)=0 or position('finances.read' in v_has)=0
     or position('finance.read' in v_member_has)=0 or position('finances.read' in v_member_has)=0 then
    raise exception 'finance_read_alias_not_supported_by_permission_helpers';
  end if;
  if exists(select 1 from public.role_permissions where permission_id=v_legacy_id)
     or exists(select 1 from public.organization_role_permissions where permission_id=v_legacy_id) then
    raise exception 'legacy_finance_read_grants_not_normalized';
  end if;
  if not (select prosecdef from pg_proc where oid='private.has_permission(uuid,text)'::regprocedure)
     or not (select prosecdef from pg_proc where oid='private.member_has_permission(uuid,uuid,text)'::regprocedure) then
    raise exception 'finance_permission_helpers_security_mode_changed';
  end if;
end $$;
select 'Finance read permission aliases verified' as result;
