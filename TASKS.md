# Suivi des tâches — DailyFlow

Dernière mise à jour : 9 décembre 2026.

Légende : ✅ terminé et vérifié · 🔄 en cours · ⬜ à faire · ⚠️ point d'attention

## Infrastructure

| Élément | État |
| --- | --- |
| GitHub | ✅ Dépôt `Global-Flow-Core/DailyFlow`, branche principale `main`, dernier commit contrôlé : `a8122f7` (Phase 4A RH). |
| Vercel | ⚠️ Projet `dailyflow`. Le dernier déploiement de production connu précède les derniers changements Finance/RH ; la limite quotidienne du plan Free a bloqué une nouvelle création de déploiement. |
| Supabase | ✅ Projet DailyFlow actif ; 31 migrations enregistrées après la fondation RH Phase 4A. |
| CI | ✅ Les workflows Quality et CI du commit RH `a8122f7` ont terminé avec succès. |
| Runtime | ℹ️ Aucun nouveau déploiement de production RH n'a encore été confirmé. |

## Phase 1 — Fondations 🔄

- ✅ Auth Supabase intégrée côté serveur, routes protégées et renouvellement de session.
- ✅ Organisations, membres, rôles, permissions et création atomique de l'entreprise.
- ✅ Gestion multi-établissements et contexte d'établissement actif.
- ✅ Contrôles RLS et permissions sur les données d'entreprise.
- ⬜ Tester inscription, confirmation e-mail, connexion, déconnexion et récupération de mot de passe avec un compte de test.
- ⬜ Vérifier les parcours de bout en bout sur plusieurs entreprises et établissements.

## Phase 2 — Commerce 🔄

- ✅ Catalogue produits et catégories.
- ✅ Clients et fournisseurs.
- ✅ Stocks par établissement et journal des mouvements.
- ✅ Ventes en brouillon, finalisation atomique, décrément de stock et paiements.
- ✅ Écritures directes sensibles révoquées au profit de RPC contrôlés.
- ⬜ Compléter les retours, transferts inter-établissements et corrections de stock avec parcours d'approbation.

## Phase 3 — Finance 🔄

### 3A — Dépenses et autres revenus
- ✅ Tables RLS, permissions et RPC d'écriture contrôlés.
- ✅ Pages de consultation et formulaires de création.

### 3B/3C — Budgets et suivi des réalisations
- ✅ Budgets par établissement, catégorie et période.
- ✅ Vue de suivi des réalisations.

### 3D — Factures et devis
- ✅ Création de factures et devis avec numérotation séquentielle par entreprise/établissement.
- ✅ Paiements partiels ou complets des factures.
- ✅ Statuts des devis et conversion atomique d'un devis accepté en facture.
- ✅ Compteurs internes déplacés dans le schéma privé.
- ⬜ Éditeur multi-lignes, taxes configurables, export PDF et parcours d'annulation/correction.

### 3E — Rapports financiers
- ✅ Rapport par période et par établissement.
- ✅ Vue consolidée sur tous les établissements actifs accessibles à l'utilisateur.
- ✅ Encaissements POS confirmés, paiements de factures, autres revenus et dépenses agrégés côté PostgreSQL sans double comptage.
- ✅ Calculs en bigint, bornes de dates adaptées au fuseau horaire de l'entreprise.
- ✅ Contrôles `finance.read`, `sales.read`, accès établissement, utilisateur authentifié et période limitée à 10 ans.
- ⬜ Exports CSV/PDF et rapports de rentabilité comptable.

## Phase 4 — Ressources humaines 🔄

### 4A — Annuaire multi-établissements ✅
- ✅ Tables `employees` et `employee_locations`, avec RLS.
- ✅ Fiches avec matricule, coordonnées professionnelles, poste, département, type de contrat, date d'embauche, notes et statut.
- ✅ Affectation à plusieurs établissements avec établissement principal.
- ✅ Permissions `hr.read` et `hr.manage` : propriétaire/administrateur peuvent gérer ; responsable peut consulter.
- ✅ Création et changement de statut via RPC contrôlés ; écritures directes navigateur révoquées.
- ✅ Test SQL de sécurité exécuté sur le projet Supabase ; aucune donnée métier créée ou modifiée pendant le test.
- ✅ CI et Quality réussis sur le commit `a8122f7`.
- ⬜ Vérifier l'interface RH sur un déploiement accessible après rétablissement du quota Vercel.

### Suites RH
- ⬜ Édition des dossiers employés et gestion des changements d'affectation.
- ⬜ Contrats et documents professionnels.
- ⬜ Présences, congés et planning.
- ⬜ Paie et exports, après validation des règles applicables par pays.

## Phase 5 — Intelligence artificielle ⬜

- ⬜ Assistant DailyFlow connecté uniquement aux données autorisées de l'entreprise.
- ⬜ API IA côté serveur, contrôle des permissions et suivi des coûts.

## Phase 6 — Abonnements et monétisation ⬜

- ⬜ Plans Free/Starter/Pro/Business à confirmer.
- ⬜ Limites d'usage par plan et gestion des abonnements.
- ⬜ Paiements Mobile Money et cartes via fournisseurs à sélectionner et tester.

## Phase 7 — Qualité et lancement ⬜

- ⬜ Tests E2E complets et tests d'isolation multi-tenant.
- ⬜ Sauvegardes, monitoring, alertes et procédure de restauration.
- ⬜ Revue sécurité externe et vérification des conditions des offres Vercel/Supabase avant commercialisation.
- ⬜ Internationalisation FR/EN et vérifications réglementaires locales.

## Contrôles de sécurité supplémentaires

- ✅ Les tables publiques exposées ont RLS activée ; aucun privilège direct n'est accordé à `anon` sur les tables publiques.
- ✅ Les tables de rôles, permissions, invitations et membres sont en lecture seule pour les utilisateurs authentifiés ; les droits de gestion des établissements et paramètres restent soumis à la RLS.
- ✅ Les tests SQL de sécurité des phases 1, 2, 3 et 4A passent.
- ⚠️ Supabase signale 16 fonctions SECURITY DEFINER exécutables par les utilisateurs authentifiés. Elles sont prévues comme RPC métier ; l'audit confirme un `search_path` vide, le refus de `anon` et des contrôles de permission. Ne pas supprimer ces droits sans remplacer les parcours concernés.
- ⚠️ La protection contre les mots de passe compromis est désactivée. Le projet est sur le plan Free ; cette fonction nécessite le plan Pro ou supérieur. Ne pas effectuer de mise à niveau payante sans validation.
- ℹ️ `private.document_counters` a RLS activée sans politique : l'accès direct est volontairement interdit, les opérations passent par les RPC prévues.

## Points d'attention actifs

- ⚠️ La nouvelle version RH et le rapport financier multi-établissements ne sont pas encore confirmés en production : le quota quotidien Vercel Free avait bloqué le déploiement manuel. Ne pas multiplier les tentatives pendant le blocage.
- ⚠️ Le contrôle Supabase Preview doit être revérifié après l'ajout de la migration RH ; la base active compte 31 migrations et le dépôt doit conserver exactement les mêmes versions.
- ⬜ Tester les parcours Auth réels par e-mail et les scénarios E2E multi-entreprises/multi-établissements.
