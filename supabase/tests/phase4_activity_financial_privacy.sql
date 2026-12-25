-- Phase 4 privacy regression checks for operational activity visibility.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef('private.capture_activity_event()'::regprocedure)
    into v_definition;

  if position(
    'case when v_visibility = ''finance'' then coalesce(v_row->>''amount_minor'',v_row->>''total_minor'') else null end'
    in v_definition
  ) = 0 then
    raise exception 'Activity capture must include financial amounts only for finance-visible events';
  end if;

  if position(
    '''currency'', case when v_visibility = ''finance'' then v_row->>''currency'' else null end,'
    in v_definition
  ) = 0 then
    raise exception 'Activity capture must include currency only for finance-visible events';
  end if;

  if position(
    '''payment_method'', case when v_visibility = ''finance'' then v_row->>''payment_method'' else null end,'
    in v_definition
  ) = 0 then
    raise exception 'Activity capture must include payment method only for finance-visible events';
  end if;

  if exists (
    select 1
    from public.role_permissions rp
    join public.roles r on r.id = rp.role_id
    join public.permissions p on p.id = rp.permission_id
    where r.is_system = true
      and r.code = 'employee'
      and p.code in ('finance.read', 'finances.read')
  ) then
    raise exception 'The default employee role must not have finance read permission';
  end if;

  if exists (
    select 1
    from public.activity_events
    where visibility <> 'finance'
      and details ?| array['amount_minor', 'currency', 'payment_method']
  ) then
    raise exception 'Non-finance activity events must not retain financial detail fields';
  end if;
end;
$$;
