-- Read-only assertions for safe default privileges in the public schema.
do $$
begin
  if exists (
    select 1
    from pg_default_acl d
    join pg_namespace n on n.oid=d.defaclnamespace
    join pg_roles owner_role on owner_role.oid=d.defaclrole
    cross join lateral aclexplode(d.defaclacl) a
    where n.nspname='public'
      and owner_role.rolname='postgres'
      and d.defaclobjtype in ('r','f','S')
      and (
        a.grantee = 0
        or a.grantee = 'anon'::regrole
        or a.grantee = 'authenticated'::regrole
      )
  ) then
    raise exception 'unsafe_default_privileges_for_public_schema';
  end if;
end
$$;
select 'Public schema default privileges verified' as result;
