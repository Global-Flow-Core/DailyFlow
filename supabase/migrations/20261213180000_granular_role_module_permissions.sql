-- Granular module-read permissions with conservative defaults by role.
-- This migration is committed to the development branch only; it is not applied to Supabase.

insert into public.permissions (code, name, description)
values
  ('dashboard.read','Consulter le tableau de bord','Accéder aux indicateurs autorisés du tableau de bord'),
  ('reports.read','Consulter les rapports','Accéder aux rapports autorisés'),
  ('assistant.read','Utiliser DailyFlow AI','Utiliser les fonctions IA autorisées'),
  ('sales.read','Consulter les ventes','Consulter les ventes autorisées'),
  ('sales.create','Enregistrer une vente','Créer une vente'),
  ('sales.update','Modifier une vente','Modifier une vente selon les règles de validation'),
  ('products.read','Consulter les produits','Consulter le catalogue produits'),
  ('products.manage','Gérer les produits','Créer et modifier les produits'),
  ('categories.read','Consulter les catégories','Consulter les catégories'),
  ('categories.manage','Gérer les catégories','Créer et modifier les catégories'),
  ('stock.read','Consulter les stocks','Consulter les niveaux et mouvements de stock autorisés'),
  ('stock.manage','Gérer les stocks','Enregistrer les mouvements de stock autorisés'),
  ('customers.read','Consulter les clients','Consulter les fiches clients autorisées'),
  ('customers.manage','Gérer les clients','Créer et modifier les fiches clients'),
  ('suppliers.read','Consulter les fournisseurs','Consulter les fournisseurs'),
  ('suppliers.manage','Gérer les fournisseurs','Créer et modifier les fournisseurs'),
  ('invoices.read','Consulter les factures','Consulter les factures autorisées'),
  ('invoices.manage','Gérer les factures','Créer et modifier les factures'),
  ('quotes.read','Consulter les devis','Consulter les devis autorisés'),
  ('quotes.manage','Gérer les devis','Créer et modifier les devis'),
  ('finances.read','Consulter les finances','Accéder aux données financières confidentielles'),
  ('finance.manage','Gérer les opérations financières','Créer et modifier les opérations financières'),
  ('hr.manage','Gérer les dossiers RH','Créer et modifier les dossiers employés'),
  ('expenses.read','Consulter les dépenses','Consulter les dépenses'),
  ('expenses.manage','Gérer les dépenses','Créer et modifier les dépenses'),
  ('revenues.read','Consulter les revenus','Consulter les revenus'),
  ('revenues.manage','Gérer les revenus','Créer et modifier les revenus'),
  ('budgets.read','Consulter les budgets','Consulter les budgets'),
  ('budgets.manage','Gérer les budgets','Créer et modifier les budgets'),
  ('locations.read','Consulter les établissements','Voir et sélectionner les établissements accessibles'),
  ('members.read','Consulter les membres','Consulter les membres et leurs affectations'),
  ('employees.read','Consulter les employés','Consulter les informations RH autorisées'),
  ('permissions.read','Consulter les permissions','Voir la matrice des permissions'),
  ('permissions.manage','Gérer les permissions','Attribuer les rôles et permissions'),
  ('connect.read','Utiliser DailyFlow Connect','Accéder aux communications autorisées'),
  ('notifications.read','Consulter les notifications','Voir les notifications autorisées'),
  ('settings.read','Consulter les paramètres','Consulter les paramètres de l’entreprise'),
  ('subscription.read','Consulter l’abonnement','Consulter le forfait et la facturation'),
  ('feedback.read','Consulter les avis clients','Consulter les avis clients reçus'),
  ('feedback.manage','Gérer les avis clients','Gérer les paramètres et statuts des avis')
on conflict (code) do nothing;

-- Owner keeps full access through the trusted owner check in getUserPermissionCodes.
-- Admin receives operational and team-management access, but no financial or subscription visibility by default.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'admin'
  and p.code in (
    'dashboard.read','reports.read','assistant.read',
    'sales.read','sales.create','sales.update',
    'products.read','products.manage','categories.read','categories.manage',
    'stock.read','stock.manage','customers.read','customers.manage',
    'suppliers.read','suppliers.manage','invoices.read','invoices.manage',
    'quotes.read','quotes.manage','locations.read','members.read','members.manage',
    'employees.read','permissions.read','permissions.manage','connect.read',
    'notifications.read','settings.read','promotions.read','promotions.manage',
    'feedback.read','feedback.manage'
  )
on conflict do nothing;

-- Managers can supervise operations but cannot see finance, subscriptions, or HR records by default.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'manager'
  and p.code in (
    'sales.read','sales.create','sales.update',
    'products.read','categories.read','stock.read','stock.manage',
    'customers.read','suppliers.read','invoices.read','quotes.read',
    'locations.read','connect.read','notifications.read'
  )
on conflict do nothing;

-- Employees receive only day-to-day operational screens; no global dashboard or financial modules.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'employee'
  and p.code in (
    'sales.read','sales.create','products.read','categories.read',
    'stock.read','customers.read','locations.read','connect.read',
    'notifications.read'
  )
on conflict do nothing;

-- Viewers are read-only and intentionally do not receive finance or subscription access.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'viewer'
  and p.code in (
    'dashboard.read','sales.read','products.read','categories.read',
    'stock.read','customers.read','suppliers.read','invoices.read',
    'quotes.read','locations.read','connect.read','notifications.read'
  )
on conflict do nothing;
