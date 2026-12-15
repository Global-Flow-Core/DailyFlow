# Promotions des abonnements DailyFlow — conception

Statut : périmètre fonctionnel préparé ; aucune table, route d'administration ou règle d'accès plateforme n'est encore créée.

## 1. Séparation stricte des responsabilités

Les promotions des abonnements DailyFlow sont des offres de la plateforme, et non des promotions commerciales d'une entreprise cliente.

- Administration exclusivement réservée aux administrateurs autorisés de Global Flow Core IX.
- Un rôle owner/admin d'une organisation cliente ne donne jamais accès à ces fonctions.
- Les permissions de l'application métier (`promotions.manage`) ne sont pas réutilisées pour l'administration plateforme.
- Les vérifications d'accès doivent être faites côté serveur et au niveau base de données/RPC.
- Aucun secret ou rôle plateforme ne doit être contrôlé uniquement par une valeur envoyée par le navigateur.

## 2. Données à prévoir

### Campagne de promotion plateforme
- Identifiant, nom interne, description.
- Code de réduction normalisé et unique.
- Type de réduction : pourcentage ou montant fixe.
- Valeur de réduction et devise lorsque le montant est fixe.
- Abonnements éligibles : Free, Standard, Premium, Ultimate, Enterprise selon sélection explicite.
- Début/fin de validité et statut : brouillon, planifiée, active, suspendue, expirée, archivée.
- Nombre maximal de redemptions global et, si choisi, limite par organisation.
- Créateur, dates de création/modification et historique d'audit.

### Utilisation / redemption
- Organisation et abonnement concernés.
- Promotion utilisée, code saisi, montant avant/après remise, devise.
- Identifiant externe du paiement/facture, clé d'idempotence.
- Statut : réservée, appliquée, annulée, remboursée.
- Horodatages et acteur serveur ayant enregistré l'opération.

## 3. Règles commerciales

- Le code doit être valide, actif, dans sa période, non épuisé et applicable au plan choisi.
- Les montants doivent être calculés côté serveur, en unités monétaires mineures, avec règles d'arrondi définies par devise.
- Une remise ne doit jamais rendre le montant négatif.
- Une utilisation ne peut être comptée qu'une seule fois : contrainte d'unicité/idempotence sur la référence de paiement.
- Les promotions ne se cumulent pas par défaut ; le cumul nécessiterait une règle produit explicite.
- Les prix catalogue approuvés des abonnements ne sont pas modifiés par une promotion.
- Les limites de plan et les droits d'accès ne changent pas parce qu'un code promotionnel est appliqué.

## 4. Parcours d'administration

1. Un administrateur plateforme authentifié ouvre la console Global Flow Core IX.
2. Il crée une campagne en brouillon et sélectionne les plans admissibles.
3. Il configure la réduction, la période et les limites.
4. Il vérifie un aperçu du prix final sans enregistrer de paiement.
5. Il publie la campagne ; toute modification importante est journalisée.
6. Il consulte les utilisations, les échecs et les remboursements.

## 5. Dépendances bloquantes avant implémentation

- Définir et mettre en place une identité administrateur plateforme distincte des rôles des organisations.
- Choisir le mécanisme de paiement/facturation et ses événements de confirmation.
- Définir la devise de référence des prix d'abonnement et les règles de taxes/facturation applicables.
- Valider la politique de cumul, les limites par organisation et le comportement en cas de remboursement.

## 6. Hors périmètre tant que les dépendances ne sont pas prêtes

- Aucun accès plateforme ne doit être attribué automatiquement à un owner/admin client.
- Aucun code promotionnel ne doit modifier le prix facturé avant l'intégration du paiement.
- Aucune modification des tarifs catalogue Standard, Premium, Ultimate ou Enterprise.
- Aucune migration de production.
