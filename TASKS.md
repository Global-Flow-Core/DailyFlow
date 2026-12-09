# Suivi des tâches — DailyFlow

Dernière mise à jour : 9 décembre 2026.

Légende : ✅ terminé et vérifié · 🔄 en cours · ⬜ à faire · ⚠️ point d'attention

## Infrastructure

| Élément | État |
| --- | --- |
| GitHub | ✅ Dépôt `Global-Flow-Core/DailyFlow`, branche principale `main`. |
| Vercel | ✅ Projet `dailyflow` ; dernier déploiement de production READY sur le commit `377cc92`. |
| Supabase | ✅ Projet `DailyFlow` actif ; 28 migrations enregistrées et présentes dans `supabase/migrations`. |
| CI | ✅ ESLint, TypeScript, Vitest et build de production réussis sur le dernier commit. |
| Runtime | ✅ Aucun groupe d'erreurs runtime détecté sur les dernières 24 heures. |

## Phase 1 — Fondations 🔄

- ✅ Auth Supabase intégrée côté serveur, routes protégées et renouvellement de session.
- ✅ Organisations, membres, rôles, permissions et création atomique de l'entreprise.
- ✅ Gestion multi-établissements et contexte d'établissement actif.
- ✅ Contrôles RLS et permissions sur les données d'entreprise.
- ⬜ Tester inscription, confirmation e-mail, connexion, déconnexion et récupération de mot de passe avec un compte de test.
- ⬜ Vérifier les parcours de bout en bout sur plusieurs entreprises et établissements.

## Phase 2 — Commerce ✅ (fondations et flux principaux)

- ✅ Catalogue produits et catégories.
- ✅ Clients et fournisseurs.
- ✅ Stocks par établissement et journal des mouvements.
- ✅ Ventes en brouillon, finalisation atomique, décrément de stock et paiements.
- ✅ Écritures directes sensibles révoquées au profit de RPC contrôlés.
- ⬜ Compléter les retours, transferts inter-établissements et corrections de stock avec parcours d'approbation.

## Phase 3 — Finance 🔄

### 3A — Dépenses et autres revenus ✅
- ✅ Tables RLS, permissions et RPC d'écriture contrôlés.
- ✅ Pages de consultation et formulaires de création.

### 3B/3C — Budgets et suivi des réalisations ✅
- ✅ Budgets par établissement, catégorie et période.
- ✅ Vue de suivi des réalisations.

### 3D — Factures et devis ✅ (première version)
- ✅ Création de factures et devis avec numérotation séquentielle par entreprise/établissement.
- ✅ Paiements partiels ou complets des factures.
- ✅ Statuts des devis et conversion atomique d'un devis accepté en facture.
- ✅ Compteurs internes déplacés dans le schéma privé.
- ⬜ Éditeur multi-lignes, taxes configurables, export PDF et parcours d'annulation/correction.
- ⬜ Tests d'intégration avec comptes authentifiés et établissements autorisés/non autorisés.

### 3E — Rapports financiers ⬜
- ⬜ Consolider ventes, paiements, dépenses, autres revenus, factures et budgets sans double comptage.
- ⬜ Ajouter filtres de période, établissement et vue consolidée de l'entreprise.

### 3E — Rapports financiers 🔄 (première version intégrée)
- ✅ Rapport par période et par établissement.
- ✅ Encaissements POS confirmés, paiements de factures, autres revenus et dépenses agrégés côté PostgreSQL.
- ✅ Calculs en bigint et bornes de dates adaptées au fuseau horaire de l'entreprise.
- ✅ Contrôles `finance.read` + `sales.read`, accès établissement, utilisateur authentifié et période limitée à 10 ans.
- ⬜ Vue consolidée multi-établissements, exports CSV/PDF et rapports de rentabilité comptable.

## Phase 4 — Ressources humaines ⬜

- ⬜ Employés, contrats, départements et affectations aux établissements.
- ⬜ Présences, congés et planning.
- ⬜ Paie et exports, après validation des règles applicables par pays.

## Phase 5 — Intelligence artificielle ⬜

- ⬜ Assistant DailyFlow connecté aux données autorisées de l'entreprise.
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

- ✅ Les 26 tables publiques ont RLS activée ; aucun privilège direct n'est accordé à `anon` sur les tables publiques.
- ✅ Les tables de rôles, permissions, invitations et membres sont en lecture seule pour les utilisateurs authentifiés ; les droits de gestion des établissements et paramètres restent soumis à la RLS.
- ✅ Les tests SQL de sécurité des phases 1, 2 et 3 passent après le durcissement des privilèges.

## Points d'attention actifs

- ⚠️ Le contrôle Supabase Preview a renvoyé : `Remote migration versions not found in local migrations directory`. La liste des versions du projet actif a été réalignée avec les fichiers du dépôt (27 versions / 27 fichiers après la Phase 3E). Il faut identifier pourquoi le contrôle Preview ne voit pas le même historique avant de s'appuyer dessus pour les prochaines migrations.
- ⚠️ Supabase Auth signale que la protection contre les mots de passe compromis est désactivée. Le projet est sur le plan Free ; cette fonction est réservée au plan Pro et supérieur. Ne pas tenter de l'activer via SQL. En attendant, régler une longueur minimale d'au moins 8 caractères et exiger chiffres, minuscules, majuscules et symboles dans Authentication → Sign In / Providers → Email. Aucun passage au plan payant n'a été effectué.
- ⚠️ Supabase signale 13 fonctions SECURITY DEFINER exécutables par les utilisateurs authentifiés. Elles sont prévues comme RPC métier ; l'audit SQL confirme qu'elles utilisent un `search_path` vide, refusent le rôle `anon` et vérifient les droits. Ne pas les supprimer sans remplacer les parcours d'écriture.
- ℹ️ Les index signalés « unused » sont normaux dans une base avec très peu de trafic/données. Ne pas les supprimer uniquement sur cette base.
- ⚠️ Le parcours Auth réel par e-mail et les tests E2E multi-tenant ne sont pas encore validés.
