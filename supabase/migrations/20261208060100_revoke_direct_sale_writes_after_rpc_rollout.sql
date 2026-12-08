-- Apply only after the application has deployed the create_sale_draft RPC.
-- This prevents direct browser updates from bypassing sale completion and stock movements.

drop policy if exists sales_insert on public.sales;
drop policy if exists sales_update on public.sales;
drop policy if exists sale_items_insert on public.sale_items;
drop policy if exists sale_items_update on public.sale_items;
drop policy if exists sale_items_delete on public.sale_items;

revoke all on table public.sales from anon, authenticated;
revoke all on table public.sale_items from anon, authenticated;
grant select on table public.sales to authenticated;
grant select on table public.sale_items to authenticated;

comment on table public.sales is
  'Les écritures de vente passent par les RPC sécurisés create_sale_draft et complete_sale.';
comment on table public.sale_items is
  'Les lignes de vente sont créées par create_sale_draft et ne sont pas modifiables directement.';
