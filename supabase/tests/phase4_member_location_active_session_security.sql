-- Member location assignment reads must be protected by a live session.
do $$
declare
  v_qual text;
begin
  select qual into v_qual
  from pg_policies
  where schemaname = 'public'
    and tablename = 'member_locations'
    and policyname = 'members can read their location assignments';

  if v_qual is null then
    raise exception 'Expected member location read policy is missing';
  end if;

  if v_qual not ilike '%has_active_auth_session%'
     or v_qual not ilike '%can_manage_org%'
     or v_qual not ilike '%auth.uid%'
     or v_qual not ilike '%status = ''active''%' then
    raise exception 'Member location read policy is missing session, manager, or active-member guard';
  end if;
end;
$$;

select 'Member location assignments require a live session and active organization membership' as result;
