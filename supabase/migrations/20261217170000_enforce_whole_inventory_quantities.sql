-- DailyFlow: inventory quantities represent countable items, never fractions.
-- Existing fractional stock-on-hand is intentionally not rounded automatically:
-- it must be reconciled with the business before enforcing that column's constraint.

alter table public.sale_items
  add constraint sale_items_quantity_whole_positive_check
  check (quantity > 0 and quantity = trunc(quantity)) not valid;

alter table public.inventory_movements
  add constraint inventory_movements_quantity_delta_whole_check
  check (quantity_delta <> 0 and quantity_delta = trunc(quantity_delta)) not valid;

alter table public.inventory_transfers
  add constraint inventory_transfers_quantity_whole_positive_check
  check (quantity > 0 and quantity = trunc(quantity)) not valid;

alter table public.inventory_levels
  add constraint inventory_levels_quantity_reserved_whole_check
  check (quantity_reserved >= 0 and quantity_reserved = trunc(quantity_reserved)) not valid;

alter table public.inventory_levels
  add constraint inventory_levels_quantity_on_hand_whole_check
  check (quantity_on_hand >= 0 and quantity_on_hand = trunc(quantity_on_hand)) not valid;

alter table public.products
  add constraint products_low_stock_threshold_whole_nonnegative_check
  check (low_stock_threshold >= 0 and low_stock_threshold = trunc(low_stock_threshold)) not valid;

comment on constraint sale_items_quantity_whole_positive_check on public.sale_items is
  'Une vente porte uniquement sur un nombre entier positif d’articles.';

comment on constraint inventory_movements_quantity_delta_whole_check on public.inventory_movements is
  'Chaque entrée ou sortie de stock porte sur un nombre entier d’articles.';

comment on constraint inventory_transfers_quantity_whole_positive_check on public.inventory_transfers is
  'Un transfert porte uniquement sur un nombre entier positif d’articles.';

comment on constraint products_low_stock_threshold_whole_nonnegative_check on public.products is
  'Le seuil d’alerte de stock est un nombre entier naturel.';

comment on constraint inventory_levels_quantity_on_hand_whole_check on public.inventory_levels is
  'Le stock physique est un nombre entier. Les anciennes lignes fractionnaires doivent être rapprochées avant validation complète de la contrainte.';
