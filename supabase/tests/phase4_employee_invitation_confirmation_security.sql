-- Read-only regression checks for verified-email employee invitation acceptance.
do $$
declare
  v_definition text;
begin
  v_definition := pg_get_functiondef('public.accept_employee_invitation(text)'::regprocedure);

  if v_definition not like '%email_confirmed_at%'
     or v_definition not like '%v_email_confirmed_at is null%' then
    raise exception 'email_invitation_must_require_confirmed_email';
  end if;

  if v_definition not like '%v_phone_confirmed_at is null%'
     or v_definition not like '%for update%' then
    raise exception 'phone_confirmation_or_single_use_lock_missing';
  end if;

  if has_function_privilege('anon','public.accept_employee_invitation(text)'::regprocedure,'EXECUTE')
     or not has_function_privilege('authenticated','public.accept_employee_invitation(text)'::regprocedure,'EXECUTE') then
    raise exception 'invitation_accept_rpc_grants_invalid';
  end if;
end
$$;

select 'Employee invitation email and phone confirmation security verified' as result;
