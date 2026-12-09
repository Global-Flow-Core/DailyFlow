-- Read-only assertions for current and future public-schema grants.
do $$
declare
  v_table record;
  v_anon oid := (select oid from pg_roles where rolname='anon');
  v_authenticated oid := (select oid from pg_roles where rolname='authenticated');
begin
  for v_table in
    select c.oid,c.relname,c.relrowsecurity
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p')
  loop
    if not v_table.relrowsecurity then
      raise exception 'rls_disabled_on_public_table_%',v_table.relname;
    end if;
    if has_table_privilege('anon',v_table.oid,'SELECT')
       or has_table_privilege('anon',v_table.oid,'INSERT')
       or has_table_privilege('anon',v_table.oid,'UPDATE')
       or has_table_privilege('anon',v_table.oid,'DELETE')
       or has_table_privilege('public',v_table.oid,'SELECT')
       or has_table_privilege('public',v_table.oid,'INSERT')
       or has_table_privilege('public',v_table.oid,'UPDATE')
       or has_table_privilege('public',v_table.oid,'DELETE') then
      raise exception 'anonymous_or_public_table_privilege_present_on_%',v_table.relname;
    end if;
  end loop;

  if exists (
    select 1
    from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclrole='postgres'::regrole
      and d.defaclnamespace='public'::regnamespace
      and d.defaclobjtype in ('r','f','S')
      and a.grantee in (0,v_anon,v_authenticated)
  ) then
    raise exception 'unsafe_default_privileges_for_postgres_public_objects';
  end if;
end
$$;
select 'Current public RLS and future postgres-object grants verified' as result;
