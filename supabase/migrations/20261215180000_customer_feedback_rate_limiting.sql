-- Protect the public customer-feedback portal against automated bursts.
-- Apply only through the approved staging migration workflow; never production implicitly.

begin;

create table if not exists private.customer_feedback_rate_limits (
  ip_fingerprint text primary key
    check (ip_fingerprint ~ '^[0-9a-f]{64}$'),
  request_count integer not null default 0
    check (request_count >= 0),
  window_started_at timestamptz not null default now()
);

revoke all on table private.customer_feedback_rate_limits from public, anon, authenticated;
grant all on table private.customer_feedback_rate_limits to service_role;
grant usage on schema private to service_role;

create or replace function private.consume_customer_feedback_rate_limit(
  p_ip_fingerprint text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_count integer;
begin
  if p_ip_fingerprint is null
    or p_ip_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate-limit fingerprint' using errcode = '22023';
  end if;

  -- Keep the private bucket table bounded without a separate scheduled job.
  delete from private.customer_feedback_rate_limits
  where window_started_at < now() - interval '1 day';

  insert into private.customer_feedback_rate_limits (
    ip_fingerprint, request_count, window_started_at
  )
  values (p_ip_fingerprint, 1, now())
  on conflict (ip_fingerprint) do update
    set request_count = case
      when private.customer_feedback_rate_limits.window_started_at <= now() - interval '15 minutes'
        then 1
      else private.customer_feedback_rate_limits.request_count + 1
    end,
    window_started_at = case
      when private.customer_feedback_rate_limits.window_started_at <= now() - interval '15 minutes'
        then now()
      else private.customer_feedback_rate_limits.window_started_at
    end
  returning request_count into v_request_count;

  return v_request_count <= 5;
end;
$$;

revoke all on function private.consume_customer_feedback_rate_limit(text) from public, anon, authenticated;
grant execute on function private.consume_customer_feedback_rate_limit(text) to service_role;

commit;
