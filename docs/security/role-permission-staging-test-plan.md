# Plan de validation des permissions et de la confidentialité

## État et objectif

Ce document décrit les contrôles à exécuter sur une base Supabase isolée avant toute activation de la matrice de permissions de DailyFlow.

- Base active identifiée : projet `DailyFlow` (`mimwarcjyhqfliuuzawz`).
- Aucune migration de cette série n'a été appliquée à ce projet.
- La création d'une branche Supabase a été refusée car le plan actuel ne prend pas en charge le branching.
- La création d'un second projet dans l'organisation a été refusée par la limite de projets gratuits.
- Ne pas remplacer les tests isolés par une exécution sur la base active.

## Matrice attendue

| Profil | Accès attendu | Accès interdit par défaut |
| --- | --- | --- |
| Propriétaire | Tous les modules et toutes les données de son organisation | Données d'une autre organisation |
| Administrateur | Ventes, catalogue, stock, clients/fournisseurs, membres, permissions, Connect, avis et promotions de l'entreprise | Finances, abonnements, identité juridique réservée au propriétaire |
| Responsable | Ventes, lecture catalogue, gestion du stock, lecture clients/fournisseurs, établissements accessibles, Connect | Finances, RH, abonnements, administration des permissions |
| Employé | Ventes opérationnelles, lecture produits/catégories/stocks, établissements accessibles, Connect et notifications | Annuaire clients, finances, coûts d'achat, chiffre d'affaires, paiements, RH, paramètres, abonnements |
| Consultation | Lecture seule des informations opérationnelles autorisées | Toute création/modification, finances, clients privés, RH, abonnements |

Les droits effectifs peuvent être personnalisés par organisation ; les tests doivent vérifier à la fois les rôles par défaut et les exceptions explicites.

## Scénarios de validation négative

### Navigation et pages serveur

- Un employé ne voit pas les modules non autorisés dans la navigation desktop ou mobile.
- L'accès direct à une URL interdite retourne une page introuvable/accès refusé avant toute lecture métier.
- Le changement d'établissement ne permet jamais de choisir un site d'une autre organisation ou non affecté.
- Un employé ne peut pas ouvrir les paramètres, les abonnements, les rapports financiers, les dossiers RH ou l'administration des permissions.

### Accès direct à Supabase / PostgREST

Exécuter chaque test avec de vrais jetons Auth de comptes de test distincts, pas avec le service_role :

- Employé : lecture de `customers` et `suppliers` refusée ; lecture de `products`, `inventory_levels` et `inventory_movements` autorisée uniquement pour les établissements affectés.
- Employé : lecture de `expenses`, `other_revenues`, `budgets`, `invoices`, `invoice_items`, `invoice_payments` et `organization_subscriptions` refusée.
- Employé : lecture des lignes de vente détaillées et des paiements (`sale_items`, `sale_payments`) refusée.
- Manager : accès stock autorisé ; lecture financière, abonnements et RH refusée.
- Admin : opérations de gestion autorisées ; accès financier et abonnement refusé.
- Viewer : les mêmes lectures opérationnelles que prévues, mais toutes les écritures refusées.
- Tous les rôles : identifiants d'une autre organisation ou d'un autre établissement refusés, même si l'UUID est connu.

### RPC et fonctions SECURITY DEFINER

- `create_sale_draft` : autoriser seulement `sales.create`.
- `complete_sale` (six paramètres) : autoriser seulement `sales.update` et un établissement accessible.
- `record_manual_inventory_movement` : autoriser `stock.manage`, refuser un utilisateur sans ce droit.
- `record_sale_payment` : exiger à la fois `sales.update` et `finances.read`.
- `get_finance_report_summary` : refuser sans `finances.read` et `sales.read`.
- Pour chaque RPC, tester utilisateur non connecté, utilisateur suspendu, organisation étrangère, établissement non accessible et identifiant invalide.
- Vérifier les privilèges EXECUTE accordés à `anon`, `authenticated` et `service_role`, ainsi que `search_path` verrouillé.

## Blocage de confidentialité identifié : colonnes financières

Les politiques RLS filtrent les lignes, pas les colonnes. L'audit en lecture seule du projet actif montre que le rôle Postgres `authenticated` possède actuellement des droits SELECT sur des colonnes sensibles, notamment :

- `sales.total_minor`, `sales.paid_minor`, `sales.subtotal_minor`, `sales.discount_minor`, `sales.tax_minor` et `sales.currency` ;
- `sale_items.unit_price_minor`, `sale_items.line_total_minor`, `sale_items.discount_minor` et `sale_items.tax_minor` ;
- `sale_payments.amount_minor`, `sale_payments.currency` et les détails de paiement ;
- `products.cost_minor`.

La migration RLS de cette branche bloque les lignes complètes de `sale_items` et `sale_payments` aux utilisateurs sans `finances.read`, mais elle ne suffit pas à protéger les colonnes sensibles de `sales` et `products`.

**Avant activation réelle**, il faut choisir et implémenter une séparation de données au niveau base/API : par exemple retirer les accès directs aux tables sensibles et fournir des RPC ou projections opérationnelles qui ne retournent que les champs nécessaires, avec des RPC financières séparées et protégées par `finances.read`. Les pages et actions qui lisent ces champs doivent être adaptées, puis les accès directs PostgREST retestés avec des jetons d'employés.

Ne pas prétendre que le chiffre d'affaires ou le coût d'achat est totalement protégé tant que ce chantier n'est pas terminé.

## Vérifications de migration

1. Créer un environnement isolé et vérifier qu'il contient le schéma attendu.
2. Appliquer les migrations dans l'ordre, avec arrêt immédiat au premier échec.
3. Contrôler les rôles, permissions et policies créés ; rechercher les anciens codes `catalog.*`, `crm.*`, `inventory.*`, `finance.read`, `sales.manage` dans les policies et RPC actives.
4. Exécuter les tests automatiques du dépôt.
5. Exécuter les tests négatifs ci-dessus avec les comptes de test.
6. Exécuter les Security Advisors Supabase et examiner chaque avertissement SECURITY DEFINER.
7. Vérifier que les données de test d'une autre organisation restent invisibles.
8. Documenter les résultats et les écarts avant de proposer une activation.

## Règle de déploiement

Aucune migration de ce lot ne doit être appliquée au projet Supabase actif, et aucune PR ne doit être fusionnée en production, tant que l'environnement isolé, les tests multi-rôles et le chantier de confidentialité des colonnes ne sont pas validés.
