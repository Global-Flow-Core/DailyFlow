# DailyFlow — modèle technique des promotions

Statut : première implémentation du périmètre commercial enregistrée dans la branche GitHub, non déployée. Aucune modification de la base Supabase de production.

## Principes non négociables

- Séparer les promotions créées par une entreprise des offres promotionnelles des abonnements DailyFlow.
- Toutes les données commerciales sont rattachées à `organization_id`; les établissements ciblés doivent appartenir à cette même organisation.
- Les autorisations sont vérifiées côté serveur et par RLS. Masquer un bouton dans l'interface ne constitue jamais une protection.
- Aucun code promotionnel ne réduit un prix tant que le calcul et l'enregistrement de la remise ne sont pas atomiques dans le flux de vente ou de facturation.
- Ne pas réutiliser les rôles d'une entreprise cliente pour accorder des droits d'administration Global Flow Core IX.

## A. Promotions commerciales des entreprises

### Tables proposées

1. `public.organization_promotions`
   - `id uuid primary key`
   - `organization_id uuid not null references public.organizations(id)`
   - `name text not null`, `description text null`
   - `code text null` (normalisé en majuscules; unicité insensible à la casse au sein d'une organisation lorsqu'il est renseigné)
   - `discount_type text not null` : `percentage` ou `fixed_amount`
   - `discount_value numeric not null` avec contrainte positive; pourcentage plafonné à 100
   - `starts_at timestamptz null`, `ends_at timestamptz null` avec contrainte de cohérence
   - `status text not null` : `draft`, `active`, `paused`, `archived`
   - `minimum_order_minor bigint null` (devise de base de l'organisation)
   - `max_redemptions integer null`
   - `created_by uuid not null references auth.users(id)`
   - `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`

2. `public.organization_promotion_locations`
   - `promotion_id uuid`, `organization_id uuid`, `location_id uuid`
   - clé étrangère composite vers l'établissement de la même organisation
   - absence de ligne = tous les établissements accessibles de l'organisation; présence de lignes = ciblage limité à ces établissements.

3. Tables de ciblage facultatives à ajouter avec les modules concernés :
   - `organization_promotion_products`
   - `organization_promotion_categories`
   Les relations doivent toujours vérifier l'appartenance à la même organisation.

4. `public.organization_promotion_redemptions` (uniquement avec l'intégration transactionnelle aux ventes)
   - référence à la promotion, organisation, établissement, vente, montant de remise, date et acteur.
   - unicité sur la vente et la promotion pour empêcher une double application.
   - compteur d'utilisations calculé à partir de ce registre, pas modifié librement depuis le navigateur.

### Accès et sécurité

- RLS activée sur toutes les tables exposées.
- Lecture limitée aux membres actifs de l'organisation qui peuvent accéder à la ressource.
- Création/modification/archivage réservés à une permission explicite `promotions.manage`, vérifiée côté serveur et par RLS. La migration suivante ajoute cette permission au catalogue et l'attribue aux rôles `owner` et `admin`; le propriétaire est également reconnu par `private.has_permission`.
- Les politiques UPDATE doivent contenir `USING` et `WITH CHECK`.
- Aucun accès direct `anon`; privilèges minimaux pour `authenticated`.
- Les limites d'utilisation doivent être contrôlées sous verrou dans la transaction qui enregistre la vente et la remise.

## B. Promotions des abonnements DailyFlow

### Tables proposées

1. `private.platform_admins`
   - `user_id uuid primary key references auth.users(id)`
   - `created_at timestamptz not null default now()`
   - table non exposée à la Data API; gestion des administrateurs par procédure d'exploitation de confiance, jamais par un rôle d'entreprise.

2. `public.platform_subscription_promotions`
   - `id uuid primary key`, `name text not null`, `description text null`
   - `code text not null` avec unicité insensible à la casse
   - `discount_type` (`percentage` ou `fixed_amount`), `discount_value numeric`
   - `starts_at`, `ends_at`, `status`, `max_redemptions`
   - `created_by uuid references auth.users(id)`, horodatages.
   - Pour une remise fixe, devise et règle de conversion à définir avec le système de facturation avant activation.

3. `public.platform_subscription_promotion_plans`
   - relation entre promotion et codes de formules éligibles (`free`, `standard`, `premium`, `ultimate`, `enterprise`).

4. `public.platform_subscription_promotion_redemptions`
   - journal d'utilisation lié à l'organisation et à la future transaction de facturation; pas de consommation avant confirmation serveur du paiement.

### Accès et sécurité

- `private.platform_admins` n'est jamais lisible par les clients.
- Toute lecture/écriture de gestion est médiée par des fonctions serveur contrôlant explicitement `auth.uid()` et l'appartenance à `private.platform_admins`.
- Les administrateurs d'organisation et les membres ordinaires n'obtiennent aucun accès à cet espace.
- Ne pas exposer une route d'administration avant que le mécanisme de provisionnement et de révocation des administrateurs plateforme soit défini et testé.

## C. Ordre d'implémentation

1. Vérifier les migrations et permissions existantes; confirmer le modèle exact de clés étrangères et les helpers d'autorisation.
2. Préparer une base de développement Supabase isolée. Le projet actuellement connecté ne présente que sa branche `main`; ne pas appliquer ces changements à la production.
3. ✅ Première version enregistrée dans GitHub : tables, RLS, permission dédiée, RPC transactionnelle de création, action serveur et page Paramètres → Promotions. Les tests d'isolation multi-organisation et multi-établissement restent à exécuter sur un environnement isolé.
4. Intégrer ensuite l'application d'une remise dans une vente, avec tests de concurrence et de non-double-utilisation.
5. Définir le provisionnement des administrateurs plateforme, puis construire les promotions d'abonnements.
6. Activer l'application des offres aux abonnements uniquement après l'intégration de la facturation et des webhooks vérifiés.

## D. Hors périmètre actuel

- Aucun paiement, abonnement ou prix n'est modifié par cette conception.
- Les tarifs mensuels validés restent : Free 0 FCFA, Standard 15 000 FCFA, Premium 35 000 FCFA, Ultimate 65 000 FCFA, Entreprise sur devis.
- Aucun quota d'employés ou de requêtes IA n'est inventé.
- Les migrations sont enregistrées dans GitHub, mais aucun schéma n'a été appliqué à Supabase et aucune donnée de production n'a été modifiée.
