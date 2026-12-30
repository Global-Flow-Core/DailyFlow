insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code in ('owner','admin') and p.code in ('hr.read','hr.manage'))
   or (r.code='manager' and p.code='hr.read')
on conflict do nothing;
delete from public.role_permissions rp using public.roles r,public.permissions p
where rp.role_id=r.id and rp.permission_id=p.id and r.code='manager' and p.code='hr.manage';
