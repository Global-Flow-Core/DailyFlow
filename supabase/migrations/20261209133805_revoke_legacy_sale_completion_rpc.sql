-- Applied to Supabase as migration 20261209133805.
-- The one-argument RPC predates the atomic sale/payment workflow.
-- The application now calls only the six-argument RPC. Keep the old function
-- for controlled service-role maintenance, but remove it from client access.
revoke all on function public.complete_sale(uuid) from public, anon, authenticated;

comment on function public.complete_sale(uuid) is
  'Legacy sale completion RPC. Client execution revoked; use the atomic six-argument complete_sale RPC.';
