-- Expose the rate-limit RPC through PostgREST while keeping it service-role-only.
begin;

create or replace function public.consume_customer_feedback_rate_limit(
  p_ip_fingerprint text
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select private.consume_customer_feedback_rate_limit(p_ip_fingerprint);
$$;

revoke all on function public.consume_customer_feedback_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_customer_feedback_rate_limit(text) to service_role;

commit;
