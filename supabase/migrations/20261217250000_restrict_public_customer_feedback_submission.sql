-- Keep public feedback submission behind the server-side IP rate limiter.
-- Direct anonymous/authenticated RPC calls would otherwise bypass the Next.js rate-limit action.
revoke all on function public.submit_customer_feedback(uuid, uuid, text, text, integer, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_customer_feedback(uuid, uuid, text, text, integer, text, text, text)
  to service_role;
