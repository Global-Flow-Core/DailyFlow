-- Ensure employee personal career access never grants visibility into colleagues' profiles.
do $$
begin
 if not exists(
   select 1 from pg_policies
   where schemaname='public' and tablename='employee_career_history'
     and policyname='employee_career_history_read_authorized'
     and qual like '%career.manage%'
     and qual not like '%has_permission(organization_id, ''career.read'')%'
 ) then
   raise exception 'career_history_must_require_hr_manage_for_colleague_records';
 end if;
 if not exists(
   select 1 from public.roles r
   join public.role_permissions rp on rp.role_id=r.id
   join public.permissions p on p.id=rp.permission_id
   where r.code='employee' and p.code='career.read'
 ) then
   raise exception 'employee_personal_career_permission_missing';
 end if;
 if exists(
   select 1 from public.roles r
   join public.role_permissions rp on rp.role_id=r.id
   join public.permissions p on p.id=rp.permission_id
   where r.code='employee' and p.code in ('career.manage','career.employer.read','recruitment.read','recruitment.manage')
 ) then
   raise exception 'employee_role_has_employer_talent_permissions';
 end if;
end $$;
