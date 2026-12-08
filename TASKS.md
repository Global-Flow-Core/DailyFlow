# Suivi des tâches — DailyFlow

Légende : ✅ terminé et vérifié · 🔄 en cours · ⬜ à faire · ⚠️ point d'attention

Dernière mise à jour : 8 décembre 2026.

## État de l'infrastructure

| Élément | État |
| --- | --- |
| GitHub `Global-Flow-Core/DailyFlow` | Branche `main`, PR #21 Phase 2F fusionnée (commit `b3457fd`) ; correctif de pré-rendu Supabase en PR #23. |
| Vercel `dailyflow` | Dépôt lié confirmé. Production du commit `b3457fd` en état READY. Les nouvelles prévisualisations sont temporairement bloquées par la limite quotidienne d'API Vercel Hobby. |
| Supabase `DailyFlow` | Projet `mimwarcjyhqfliuuzawz`, actif. 18 tables, RLS sur les 18, 13 migrations appliquées ; 17 permissions et 62 liens de rôles. |

## Phase 0 — Audit ✅

- ✅ Dépôt, Vercel et Supabase inspectés ; problèmes remontés dans le rapport d'audit du 4 décembre 2026.

## Phase 1 — Fondations

### 1A — Design system et structure de l'application ✅ (poussée sur GitHub)

- ✅ Design tokens bleu nuit / bleu électrique, modes clair et sombre (vérifié par captures d'écran).
- ✅ Composants shadcn-style : Button, Card, Badge, Input, Skeleton, Sheet (page `/design-system`, hors production).
- ✅ Sidebar bleu nuit groupée (20 modules), topbar, navigation mobile (barre basse + menu latéral).
- ✅ 20 modules routés : dashboard + 19 pages « module en préparation » sans aucune donnée.
- ✅ États de chargement (skeleton), d'erreur et 404 réel (URL inconnue → HTTP 404, vérifié).
- ✅ Tableau de bord sans valeur fictive (« — » et « Aucune donnée pour le moment »).
- ✅ Utilitaire monétaire multi-devises (unités mineures) avec tests.
- ✅ Vérifications : `tsc` sans erreur · ESLint sans erreur · 27 tests Vitest passent · build de production OK ·
  21 routes servies en HTTP 200 (accueil + 20 modules) ; /design-system et les URL inconnues répondent bien 404 · aucune erreur console ·
  bascule clair/sombre et menu mobile testés avec Playwright.
- ⚠️ Fichiers locaux de l'ancienne ébauche remplacés (jamais poussés) : `lib/nav.ts`, `lib/format.ts`,
  `nav-links.tsx`, `page-placeholder.tsx`, pages `tasks` et `calendar` (hors périmètre du nouveau prompt).
- ⚠️ `engines.node = 22.x` : fixe la version de Node sur Vercel (le projet Vercel était réglé sur Node 26.x).
- ⬜ Internationalisation FR/EN (structure à mettre en place avant les écrans métier).

### 1A-bis — Interfaces des modules ✅ (terminée et intégrée à `main`)

- ✅ Interfaces des modules : tableaux vides adaptés, cartes KPI sans valeurs inventées, actions non disponibles désactivées tant que le backend n'existe pas.
- ✅ Aperçus dédiés : tableau de bord (graphiques et activité à l'état vide), facture/devis, panneau DailyFlow AI, abonnements et paramètres.
- ✅ Composant partagé couvrant les modules commerce, finance, rapports, employés, permissions, notifications, assistant, paramètres et abonnement.
- ✅ Section « Ce que vous pourrez faire » sur chaque module, sans inventer de données ni prétendre que les actions sont déjà actives.
- ✅ Corrections JSX intégrées à `main` via la PR #2 (`d49d9fa`, merge `5b8ea01`).
- ✅ CI de la PR et CI de `main` réussies : installation, ESLint, TypeScript, Vitest et build de production.
- ✅ Connexion Vercel relue : le projet `dailyflow` est lié à `Global-Flow-Core/DailyFlow`.
- ✅ Preview Vercel du commit `d49d9fa` en état READY ; la compilation Next.js est terminée.
- ✅ Ajustements responsive intégrés : en-têtes empilés sur mobile, actions flexibles, cartes de paramètres et aperçus facture/devis adaptés aux écrans étroits (PR #4).
- ⚠️ Une revue visuelle interactive sur téléphone reste souhaitable, mais n'empêche pas la clôture de cette étape d'interface.
- ✅ Déploiement Vercel de production depuis `Global-Flow-Core/DailyFlow` vérifié READY sur le commit `b1d8ced`.
- ✅ Phase 1A-bis clôturée.


### 1B — Schéma multi-tenant et RLS ✅

- ✅ Schéma initial appliqué au projet Supabase `mimwarcjyhqfliuuzawz` : organizations, organization_members, locations, member_locations, roles, permissions, role_permissions, invitations et organization_settings.
- ✅ 5 rôles prédéfinis, 13 permissions et 46 associations rôle/permission.
- ✅ RLS activée sur les 9 tables publiques ; 21 politiques installées. Les fonctions d'autorisation sont dans le schéma privé et ne sont pas exécutables par `anon`.
- ✅ Deux migrations enregistrées dans Supabase et leurs fichiers SQL ajoutés à la branche `feat/phase-1b-multitenant-foundation`.
- ✅ Index de clés étrangères ajoutés après le contrôle des Advisors ; protection du transfert de propriété renforcée.
- ✅ Tests d'isolation transactionnels réussis avec deux propriétaires et un employé : chaque propriétaire ne voit que son entreprise ; l'employé ne voit que son établissement assigné. Les données de test ont été annulées (ROLLBACK), aucune donnée de test conservée.
- ✅ Advisors Supabase : contrôles sécurité, performance et santé exécutés ; aucun problème de sécurité signalé. Les seuls avis restants sont des index non utilisés dans une base encore vide.
- ✅ PR #5 fusionnée dans `main` (commit `b64723a`) ; CI réussie (ESLint, TypeScript, Vitest, build).
- ✅ Déploiement Vercel de production du commit `b64723a` en état READY.

### 1C — Authentification 🔄 (intégration terminée ; parcours e-mail à valider)

- ✅ Variables Vercel `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configurées pour production, preview et développement.
- ✅ Dépendances épinglées : `@supabase/ssr` 0.12.7 et `@supabase/supabase-js` 2.120.0 ; lockfile mis à jour.
- ✅ Clients Supabase navigateur et serveur créés avec sessions par cookies (PKCE) ; clé publishable prioritaire et fallback sur l'ancienne clé anon pour les environnements existants/CI.
- ✅ Proxy Next.js 16 (`src/proxy.ts`) : renouvellement de session et vérification des claims.
- ✅ Toutes les pages de l'espace applicatif sont protégées côté serveur avec `auth.getUser()` ; bouton de déconnexion ajouté.
- ✅ Écrans de connexion, inscription, mot de passe oublié et réinitialisation ; route de retour e-mail `/auth/callback`.
- ✅ Vérifications locales : ESLint, TypeScript, build de production et 30 tests Vitest réussis.
- ✅ PR #7 fusionnée dans `main` (commit `f009072`) ; CI réussie (ESLint, TypeScript, Vitest, build).
- ✅ Preview Vercel et déploiement de production du commit `f009072` en état READY.
- ⬜ Configurer les URL de redirection Auth, les modèles e-mail et un service d'envoi fiable dans Supabase.
- ⬜ Tester inscription, confirmation e-mail, connexion, déconnexion et récupération sur un compte de test.
- ⚠️ Le parcours réel par e-mail n'a pas encore été testé ; aucun compte utilisateur de test n'a été créé.
- ⚠️ Les anciennes variables Supabase mal nommées avec le préfixe `NEXT_PUBLIC_` doivent être auditées puis nettoyées prudemment ; ne pas exposer de clé secrète ou de mot de passe de base de données au navigateur.

### 1D — Création d'entreprise et gestion des établissements 🔄 (intégrée et déployée)

- ✅ Écran d'onboarding : création atomique de l'entreprise, du premier établissement, du propriétaire et des paramètres.
- ✅ Choix du pays, de la devise principale et du fuseau horaire.
- ✅ Contexte d'entreprise et d'établissement actif ; sélecteurs et cookies HttpOnly validés côté serveur.
- ✅ Écran de gestion des établissements ; ajout réservé au propriétaire et aux administrateurs, contrôlé aussi par la RLS.
- ✅ Fonction RPC appliquée dans Supabase (20261208051328_create_organization_onboarding_rpc) ; anon ne peut pas l'exécuter, authenticated le peut.
- ✅ PR #8 fusionnée dans main (commit bafc890) ; CI réussie : ESLint, TypeScript, 33 tests et build.
- ✅ Preview Vercel READY ; déploiement de production du commit bafc890 READY.
- ⬜ Tests de bout en bout après activation de l'Auth et création d'un compte de test.

### 1E — Dashboard alimenté par les données réelles 🔄

- ✅ Afficher les informations réelles de l'entreprise active : nom, pays, devise et fuseau horaire.
- ✅ Afficher les établissements accessibles selon les droits du membre et signaler celui qui est sélectionné.
- ✅ PR #11 fusionnée (commit `99b64f7`) ; CI réussie (ESLint, TypeScript, Vitest et build) ; déploiement de production READY.
- ⬜ Connecter les indicateurs aux modules Ventes, Dépenses, Trésorerie et Stock lorsqu'ils existeront ; ne pas afficher de valeurs fictives.
- ⬜ Ajouter les filtres de période et d'établissement après la mise en place des premières données métier.

## Phases suivantes ⬜

## Phase 2 — Commerce 🔄

### 2A — Fondation de données Commerce et RLS 🔄

- ✅ 8 tables créées : catégories, produits, clients, fournisseurs, ventes, lignes de vente, niveaux de stock et mouvements de stock.
- ✅ Isolation par entreprise via les clés étrangères composites ; ventes et stocks également limités aux établissements autorisés.
- ✅ 21 politiques RLS sur les 8 tables ; droits basés sur les permissions du rôle.
- ✅ 4 permissions ajoutées (catalog.read/manage et crm.read/manage) ; 17 permissions au total et 62 liens de rôles.
- ✅ Journal des mouvements de stock append-only ; RPC record_inventory_movement qui met à jour le solde et écrit le mouvement dans une seule transaction.
- ✅ Privilèges minimaux : aucun accès anon ; pas d'écriture directe des soldes ni de suppression des mouvements par authenticated.
- ✅ 7 index de clés étrangères ajoutés ; Advisors performance : aucun FK non indexé. Les 29 index non utilisés sont informatifs dans une base vide.
- ⚠️ Advisors sécurité : les RPC `SECURITY DEFINER` sont intentionnels et protégés par des contrôles d'autorisation. La protection contre les mots de passe compromis reste désactivée dans Supabase Auth.
- ✅ Catalogue Produits et Catégories : listes réelles et création, formulaires visibles selon `catalog.manage`, lectures selon `catalog.read` (PR #14).
- ✅ CRM Clients et Fournisseurs : listes réelles et création selon `crm.manage` ; données partagées entre établissements (PR #16).
- ✅ Stock par établissement : consultation des quantités réelles et enregistrement des mouvements via le RPC sécurisé existant (PR #19).
- ✅ Ventes : création de brouillons multi-produits et historique par établissement ; les brouillons ne déclenchent ni sortie de stock ni encaissement (PR #20).
- ✅ Phase 2F fusionnée dans `main` (PR #21) et déployée en production sur Vercel (commit `b3457fd`, READY). Création atomique des brouillons, finalisation avec sortie de stock atomique et journal `sale_payments`.
- ✅ Migration de sécurisation finale appliquée : les rôles `anon` et `authenticated` ne peuvent plus écrire directement dans `sales` et `sale_items` ; les lectures authentifiées et les RPC sécurisés restent autorisés.
- ✅ Vérification SQL en lecture seule réussie : RLS, droits des RPC et révocation des écritures directes confirmés ; aucune donnée métier de test créée.
- 🔄 PR #23 : correction proposée avec `connection()` avant la lecture de session Supabase, pour supprimer les erreurs Next.js `Date.now()` au pré-rendu. Preview Vercel bloquée par la limite quotidienne d'API ; validation en attente.
- ⬜ Tests d'isolation avec plusieurs entreprises et plusieurs établissements ; aucune donnée métier de test n'a été créée dans la base réelle.

## Phases suivantes ⬜

- Phase 3 — Finances · Phase 4 — Entreprise · Phase 5 — Intelligence ·
  Phase 6 — Monétisation · Phase 7 — Qualité et lancement.

## Points ouverts (avant le lancement)

- ⚠️ Vercel : protection d'authentification active sur les URL `vercel.app` ; plan Hobby (usage commercial à vérifier).
- ⚠️ Supabase : plan gratuit (sauvegardes, fiabilité commerciale à vérifier).
- ✅ `package-lock.json` ajouté (623 paquets, un seul hôte de téléchargement, empreintes d'intégrité complètes, `npm audit` : 0 vulnérabilité ; `npm ci` et build vérifiés sur une copie propre).
- ⚠️ Tests Playwright de bout en bout (auth) : à exécuter sur un vrai compte de test ; aucun parcours complet n'a encore été validé après le déploiement.
- ⚠️ Flux de paiement B (paiements des clients des entreprises) : enregistrement seul ou encaissement réel ?

## Incidents

- **8 décembre 2026 — erreurs de pré-rendu Next.js 16 :** les journaux de production ont révélé `Date.now()` appelé par Supabase Auth pendant le pré-rendu des routes protégées. Correctif centralisé dans `getActiveBusinessContext()` proposé en PR #23 ; sa prévisualisation est bloquée par la limite quotidienne Vercel.

- **5 décembre 2026 — déploiement Vercel en échec sur le commit `6c0342b` (62 erreurs « Module not found »).**
  Cause : la Phase 1A a été poussée en deux commits, et le premier ne contenait pas encore les dossiers
  `src/components`, `src/config` et `src/lib` (24 fichiers, ajoutés par `3e766b5`). Les 62 erreurs se répartissent en
  38 (19 pages de modules × 2 imports : `module-placeholder` et `config/modules`) et 24 (layout, accueil,
  tableau de bord, 404, erreur, chargement, design-system). Aucun défaut de code : l'état de `3e766b5` se construit
  sans erreur. Règle adoptée : pousser en **un seul commit atomique** et reproduire le build sur l'arbre exact avant tout push.
