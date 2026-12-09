-- Read-only assertions for least-privilege grants on public tables.
do $$
declare
  v_table record;
begin
  for v_table in
    select c.oid, c.relname, c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p')
  loop
    if not v_table.relrowsecurity then
      raise exception 'rls_disabled_on_public_table_%',v_table.relname;
    end if;
    if has_table_privilege('anon',v_table.oid,'SELECT')
       or has_table_privilege('anon',v_table.oid,'INSERT')
       or has_table_privilege('anon',v_table.oid,'UPDATE')
       or has_table_privilege('anon',v_table.oid,'DELETE') then
      raise exception 'anon_table_privilege_present_on_%',v_table.relname;
    end if;
  end loop;

  if has_table_privilege('authenticated','public.roles','INSERT')
     or has_table_privilege('authenticated','public.roles','UPDATE')
     or has_table_privilege('authenticated','public.roles','DELETE')
     or has_table_privilege('authenticated','public.permissions','INSERT')
     or has_table_privilege('authenticated','public.permissions','UPDATE')
     or has_table_privilege('authenticated','public.permissions','DELETE')
     or has_table_privilege('authenticated','public.role_permissions','INSERT')
     or has_table_privilege('authenticated','public.role_permissions','UPDATE')
     or has_table_privilege('authenticated','public.role_permissions','DELETE') then
    raise exception 'reference_catalog_direct_writes_must_be_revoked';
  end if;

  if has_table_privilege('authenticated','public.invitations','INSERT')
     or has_table_privilege('authenticated','public.invitations','UPDATE')
     or has_table_privilege('authenticated','public.invitations','DELETE')
     or has_table_privilege('authenticated','public.organization_members','INSERT')
     or has_table_privilege('authenticated','public.organization_members','UPDATE')
     or has_table_privilege('authenticated','public.organization_members','DELETE') then
    raise exception 'membership_direct_writes_must_be_revoked';
  end if;

  if has_table_privilege('authenticated','public.organizations','INSERT')
     or has_table_privilege('authenticated','public.organizations','UPDATE')
     or has_table_privilege('authenticated','public.organizations','DELETE')
     or has_column_privilege('authenticated','public.organizations','owner_user_id','UPDATE')
     or has_column_privilege('authenticated','public.organizations','slug','UPDATE')
     or has_column_privilege('authenticated','public.organizations','status','UPDATE') then
    raise exception 'protected_organization_fields_must_not_be_writable';
  end if;

  if not has_column_privilege('authenticated','public.organizations','name','UPDATE')
     or not has_column_privilege('authenticated','public.organizations','legal_name','UPDATE')
     or not has_column_privilege('authenticated','public.organizations','country_code','UPDATE')
     or not has_column_privilege('authenticated','public.organizations','base_currency','UPDATE')
     or not has_column_privilege('authenticated','public.organizations','timezone','UPDATE') then
    raise exception 'approved_organization_update_columns_missing';
  end if;

  if has_table_privilege('authenticated','public.locations','DELETE')
     or has_table_privilege('authenticated','public.member_locations','DELETE')
     or has_table_privilege('authenticated','public.organization_settings','DELETE') then
    raise exception 'organization_management_delete_grants_must_be_revoked';
  end if;
end
$$;
select 'Public table RLS and least-privilege grants verified' as result;
