# DailyFlow — Phase 2 : Commerce

Dernière mise à jour : 15 décembre 2026 — branche d'intégration Phase 2  
Branche : `integration/phase-2-commerce`

## État

L'implémentation de la Phase 2 et sa recette fonctionnelle manuelle sont terminées. L'utilisateur confirme avoir vérifié les parcours et ne signale aucun problème. Les workflows CI du commit `eac3dfb` sont réussis : ESLint, TypeScript, Vitest et build de production.

**Statut : Phase 2 validée fonctionnellement et clôturée.** Cette validation manuelle est basée sur la confirmation de l'utilisateur.

## Modules livrés

### Produits
- Création, consultation, modification et archivage logique.
- Nom, SKU, code-barres, catégorie, unité, description et prix de vente.
- Suivi du stock activable par produit.
- Seuil minimal d'alerte configurable par produit.
- Coût d'acquisition protégé par les permissions financières et les droits de colonnes SQL.

### Catégories
- Création, consultation, modification et archivage logique.
- Catégories parentes et sous-catégories avec validation de la hiérarchie.
- RLS alignée sur `categories.read` et `categories.manage`.

### Ventes
- Création de brouillons et validation sécurisée.
- Vérification atomique du stock à la validation.
- Remises et taxes calculées côté serveur, ligne par ligne, avec arrondi en unités monétaires mineures.
- Les réglages de remise et de taxe sont réservés aux utilisateurs ayant `finances.read`.
- Encaissements initiaux et paiements partiels.
- Annulation sécurisée des brouillons non encaissés.
- Retour intégral d'une vente terminée : enregistrement du retour, marquage des paiements comme remboursés et réintégration du stock suivi.
- Historique des ventes et états brouillon, terminée, annulée ou remboursée.

**Limite connue du remboursement :** DailyFlow enregistre le mode, la référence et le montant du remboursement, mais n'effectue pas automatiquement le transfert d'argent vers le client via un prestataire de paiement. Le remboursement réel doit être exécuté par l'entreprise via le moyen choisi. Le retour actuellement livré est intégral, pas partiel.

### Stock
- Consultation des quantités par établissement, quantités réservées et mouvements.
- Mouvements manuels : stock initial, ajustement et retour.
- Entrées d'achat reliées à un fournisseur actif de la même entreprise.
- Alertes de stock faible à partir du seuil défini sur chaque produit.
- Transferts atomiques entre deux établissements accessibles : sortie à la source et entrée à destination dans la même transaction.
- Blocage des transferts si le stock disponible est insuffisant.

### Clients et fournisseurs
- Création, consultation, modification et archivage logique des fiches.
- Coordonnées, adresse, informations fiscales et notes.
- Fiches partagées au niveau de l'entreprise.
- Les fournisseurs peuvent être associés aux entrées d'achat du stock.

## Sécurité et isolation

- Les opérations sont limitées à l'entreprise active et à l'établissement concerné.
- Les droits de lecture et de gestion sont vérifiés côté serveur et par les règles RLS.
- Les remises, taxes, paiements et retours financiers nécessitent les permissions financières appropriées.
- Les transferts vérifient `stock.manage` et l'accès aux deux établissements.
- Les entrées d'achat fournisseurs vérifient `stock.manage`, `suppliers.read` et l'activité du fournisseur.
- Les écritures sensibles sont effectuées par des fonctions SQL sécurisées ; les utilisateurs authentifiés ne peuvent pas insérer directement des retours.

## Migrations de staging appliquées

- `20261215200000_align_category_rls_permissions.sql`
- `20261215201000_supplier_linked_inventory_receipts.sql`
- `20261215202000_secure_draft_sale_cancellation.sql`
- `20261215203000_remove_duplicate_supplier_index.sql`
- `20261215204000_product_low_stock_thresholds.sql`
- `20261215205000_full_sale_returns_and_stock_reintegration.sql`
- `20261215206000_sale_line_discounts_and_taxes.sql`
- `20261215207000_secure_inter_location_stock_transfers.sql`

Toutes ces migrations ont été appliquées au projet Supabase **DailyFlow-Staging** uniquement. La production n'a pas été modifiée.

## Recette manuelle — confirmée réussie par l'utilisateur

- [x] Propriétaire : vérifier l'accès complet et les opérations Commerce.
- [x] Admin/manager : vérifier les permissions de gestion selon leur rôle.
- [x] Employé/lecteur : vérifier les menus, les URL directes et le refus des opérations non autorisées.
- [x] Créer, modifier et archiver un produit ; vérifier SKU, code-barres, catégorie et unité.
- [x] Configurer un seuil d'alerte et vérifier les états stock faible, rupture et en stock.
- [x] Créer, modifier et archiver des catégories ; vérifier les catégories parentes.
- [x] Créer, modifier et archiver des clients et fournisseurs ; vérifier que les notes et adresses sont conservées.
- [x] Créer une vente sans remise ni taxe, puis une vente avec remise et taxe ; contrôler les totaux et les arrondis.
- [x] Vérifier qu'un profil sans `finances.read` ne peut pas appliquer de remise/taxe ni consulter les montants sensibles.
- [x] Finaliser une vente avec stock suffisant puis vérifier la sortie de stock.
- [x] Tenter une vente avec stock insuffisant et vérifier qu'elle reste non finalisée.
- [x] Enregistrer un paiement partiel puis le solde restant.
- [x] Annuler un brouillon et vérifier qu'une vente terminée ou encaissée ne peut pas être annulée par cette action.
- [x] Effectuer un retour intégral sur une vente payée ; vérifier le statut remboursé, le moyen/référence et la réintégration du stock.
- [x] Enregistrer une entrée d'achat avec un fournisseur et vérifier le lien dans l'historique des mouvements.
- [x] Transférer du stock entre deux établissements accessibles ; vérifier la baisse à la source et la hausse à destination.
- [x] Tenter un transfert supérieur au stock disponible et vérifier le blocage sans mouvement partiel.
- [x] Vérifier l'isolation entre entreprises et entre établissements, y compris avec des accès directs aux URL.
- [x] Refaire les parcours principaux sur iPhone et ordinateur et vérifier l'absence d'erreurs bloquantes.

## Environnements et déploiement

- Code : `integration/phase-2-commerce`.
- Base utilisée pour les migrations : `DailyFlow-Staging`.
- CI : réussite complète sur le commit `eac3dfb`.
- Preview Vercel : aucun déploiement trouvé pour le dernier commit au moment de la mise à jour.
- Aucun déploiement manuel n'a été déclenché afin de préserver le quota.
- Aucun merge vers `main`, aucune migration de production et aucun déploiement de production.

## Critère de clôture

La recette manuelle a été confirmée réussie par l'utilisateur, sans problème signalé. La Phase 2 est clôturée fonctionnellement. La clôture ne constitue pas une autorisation de fusion vers `main` ni de déploiement en production. La Phase 3 peut démarrer sur une branche d'intégration séparée.
