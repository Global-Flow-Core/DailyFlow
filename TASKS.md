# Suivi des tâches — DailyFlow

Légende : ✅ terminé et vérifié · 🔄 en cours · ⬜ à faire · ⚠️ point d'attention

Dernière mise à jour : 8 décembre 2026.

## État de l'infrastructure

| Élément | État |
| --- | --- |
| GitHub `Ivnx208/DailyFlow` | Branche `main`. Phase 1A poussée après approbation (voir l'historique Git). |
| Vercel `dailyflow` | Lié à GitHub : chaque push sur `main` déclenche un déploiement de production. Variables Supabase mises à jour vers le nouveau projet. |
| Supabase `dailyflow` | Projet recréé (Paris), vérifié : 0 table, 0 utilisateur. Aucune migration appliquée. |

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

### 1A-bis — Interfaces des modules 🔄 (en cours)

- 🔄 Première couche d'interfaces préparée sur une branche dédiée : tableaux vides adaptés aux modules, cartes KPI sans valeurs inventées, recherche/filtres/export/actions désactivés tant que le backend n'existe pas.
- 🔄 Aperçus visuels dédiés : tableau de bord (graphiques et activité à l'état vide), facture/devis (aperçu du document), panneau DailyFlow AI, abonnements et paramètres.
- 🔄 Modules couverts par le composant partagé : commerce, finance, rapports, employés, permissions, notifications, assistant, paramètres et abonnement.
- 🔄 Ajout d'une section « Ce que vous pourrez faire » sur chaque module, alimentée par les fonctionnalités déclarées dans la configuration : le périmètre est visible sans inventer de données ni prétendre que les actions sont actives.
- ⚠️ Preview Vercel du composant partagé passée en état READY : compilation Next.js réussie, vérification TypeScript réussie, génération des pages statiques terminée. Avertissements npm de peer-dependencies ESLint 10 / plugins ESLint attendus ; à traiter avant validation finale.
- ⬜ Compléter les détails visuels propres à chaque module et revoir les états vides sur mobile.
- 🔄 Workflow GitHub Actions ajouté (`.github/workflows/ci.yml`) pour exécuter `npm ci`, ESLint, TypeScript, Vitest et le build sur les PR et les branches `feature/**` ; aucun run n'est encore remonté pour cette branche, donc les contrôles ne sont pas considérés comme réussis.
- ⬜ Vérifier lint, tests Vitest, routes HTTP et affichage responsive sur la dernière version de la branche.
- ⚠️ La liaison Vercel consultée par l'intégration pointe toujours vers `Ivnx208/DailyFlow`. Une tentative de Preview depuis `Global-Flow-Core/DailyFlow` a été refusée par Vercel car ce dépôt n'est pas reconnu par la connexion Git de ce projet ; aucun déploiement de production n'a été lancé.
- ⚠️ La branche de la PR est en avance de 10 commits et en retard de 2 sur `main` ; elle doit être resynchronisée avant toute fusion.
- ⬜ Valider la Pull Request avant toute fusion.

### 1B — Schéma multi-tenant et RLS ⬜

- ⬜ Préparer les migrations SQL (organizations, membres, rôles, permissions, invitations, paramètres).
- ⬜ **Te les expliquer avant toute application sur Supabase.**
- ⬜ Politiques RLS sur toutes les tables privées + tests d'isolation entre deux entreprises.

### 1C — Authentification ⬜

- ⬜ Inscription, connexion, déconnexion, confirmation e-mail, mot de passe oublié, réinitialisation.
- ⬜ Protection des routes (actuellement **toutes les routes sont publiques**), sessions sécurisées, profil.
- ⚠️ Configuration Auth dans le tableau de bord Supabase (URL du site, e-mails) et service d'envoi d'e-mails.

### 1D — Création d'entreprise et sélecteur d'organisation ⬜
### 1E — Dashboard alimenté par les données réelles ⬜

## Phases suivantes ⬜

- Phase 2 — Commerce · Phase 3 — Finances · Phase 4 — Entreprise · Phase 5 — Intelligence ·
  Phase 6 — Monétisation · Phase 7 — Qualité et lancement.

## Points ouverts (avant le lancement)

- ⚠️ Vercel : protection d'authentification active sur les URL `vercel.app` ; plan Hobby (usage commercial à vérifier).
- ⚠️ Supabase : plan gratuit (sauvegardes, fiabilité commerciale à vérifier).
- ✅ `package-lock.json` ajouté (623 paquets, un seul hôte de téléchargement, empreintes d'intégrité complètes, `npm audit` : 0 vulnérabilité ; `npm ci` et build vérifiés sur une copie propre).
- ⚠️ Tests Playwright de bout en bout (auth) : à exécuter sur ta machine ou via GitHub Actions (non testé).
- ⚠️ Flux de paiement B (paiements des clients des entreprises) : enregistrement seul ou encaissement réel ?

## Incidents

- **5 décembre 2026 — déploiement Vercel en échec sur le commit `6c0342b` (62 erreurs « Module not found »).**
  Cause : la Phase 1A a été poussée en deux commits, et le premier ne contenait pas encore les dossiers
  `src/components`, `src/config` et `src/lib` (24 fichiers, ajoutés par `3e766b5`). Les 62 erreurs se répartissent en
  38 (19 pages de modules × 2 imports : `module-placeholder` et `config/modules`) et 24 (layout, accueil,
  tableau de bord, 404, erreur, chargement, design-system). Aucun défaut de code : l'état de `3e766b5` se construit
  sans erreur. Règle adoptée : pousser en **un seul commit atomique** et reproduire le build sur l'arbre exact avant tout push.
