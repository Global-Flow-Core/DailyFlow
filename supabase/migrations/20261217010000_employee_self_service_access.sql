-- Phase 4C: expose a minimal employee self-service area without exposing other employees.
insert into public.permissions(code,name,description)
values ('my-hr.read','Accéder à mon espace RH','Consulter ses propres présences, congés et évaluations')
on conflict(code) do nothing;

insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code in ('owner','admin','manager','employee') and p.code='my-hr.read'
on conflict do nothing;

drop policy if exists employees_select_self on public.employees;
create policy employees_select_self on public.employees
for select to authenticated
using (user_id=(select auth.uid()));

comment on policy employees_select_self on public.employees is
'Linked employees may read their own employee profile; other employee records remain protected by hr.read and location access.';
