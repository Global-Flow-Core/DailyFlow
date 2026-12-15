# Suivi des tâches — DailyFlow

Dernière mise à jour : 13 décembre 2026.

Légende : ✅ terminé et vérifié · 🔄 en cours · ⬜ à faire · ⚠️ point d'attention

## Infrastructure

| Élément | État |
| --- | --- |
| GitHub | ✅ Dépôt `Global-Flow-Core/DailyFlow`, branche principale `main`. |
| Vercel | ✅ Projet `dailyflow` ; dernier déploiement de production READY sur le commit `fd0dcdd`. Le déploiement des changements plus récents attend la réinitialisation du quota Vercel Hobby. |
| Supabase | ✅ Projet `DailyFlow` actif ; 31 migrations enregistrées et présentes dans `supabase/migrations`. |
| CI | ✅ ESLint, TypeScript, Vitest et build de production réussis sur le commit `a8122f7`. |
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

### 3E — Rapports financiers 🔄 (première version intégrée)
- ✅ Rapport par période, pour un établissement ou tous les établissements actifs accessibles à l'utilisateur.
- ✅ Encaissements POS confirmés, paiements de factures, autres revenus et dépenses agrégés côté PostgreSQL sans double comptage.
- ✅ Calculs en bigint et bornes de dates adaptées au fuseau horaire de l'entreprise.
- ✅ Contrôles `finance.read` + `sales.read`, utilisateur authentifié et accès à chaque établissement agrégé.
- ⬜ Détail comparatif par établissement, exports CSV/PDF et rapports de rentabilité comptable.

## Phase 4 — Ressources humaines 🔄

### 4A — Annuaire des employés 🔄 (première version intégrée)
- ✅ Fiches employés avec matricule, coordonnées professionnelles, poste, département, type de contrat, date d'embauche et statut.
- ✅ Affectation d'un employé à plusieurs établissements avec un établissement principal.
- ✅ Permissions `hr.read` et `hr.manage`, RLS et RPC sécurisés ; création et changement de statut via RPC, sans écriture directe des tables depuis le navigateur.
- ⬜ Modification complète des fiches, gestion structurée des départements et historique des changements.

### 4B — Temps et absences ⬜
- ⬜ Présences, congés, absences et planning.

### 4C — Paie ⬜
- ⬜ Paie, bulletins et exports, après validation des règles applicables par pays.

## Phase 5 — Intelligence artificielle ⬜

- ⬜ Assistant DailyFlow connecté aux données autorisées de l'entreprise.
- ⬜ API IA côté serveur, contrôle des permissions et suivi des coûts.

## Phase 6 — Abonnements et monétisation ⬜

- 🔄 Grille tarifaire mensuelle approuvée : Free (1–2 établissements, 0 FCFA), Standard (3–5, 15 000 FCFA/mois), Premium (6–15, 35 000 FCFA/mois), Ultimate (16–25, 65 000 FCFA/mois) et Entreprise (plus de 25, sur devis).
- ✅ Les prix et seuils des formules ont été confirmés par le propriétaire du produit ; ne pas les redemander ni les modifier sans validation.
- ⬜ Développer les changements de formule, renouvellements, facturation et période de grâce côté serveur.
- ⬜ Définir les fonctionnalités, quotas et limites détaillées de chaque formule.
- ⬜ Développer le calcul sécurisé du nombre d'établissements, les changements de formule, les renouvellements et la période de grâce.
- ⬜ Intégrer et tester les paiements Mobile Money et cartes via des fournisseurs sélectionnés ; vérification des paiements côté serveur et webhooks signés.
- ⬜ Historique des transactions, factures d'abonnement et gestion des échecs de paiement.
- ⚠️ La grille visible dans l'interface est une présentation uniquement : aucun abonnement ni paiement n'est encore activé.

## Phase 7 — Qualité et lancement ⬜

- ⬜ Tests E2E complets et tests d'isolation multi-tenant.
- ⬜ Sauvegardes, monitoring, alertes et procédure de restauration.
- ⬜ Revue sécurité externe et vérification des conditions des offres Vercel/Supabase avant commercialisation.
- ⬜ Internationalisation FR/EN et vérifications réglementaires locales.

## Contrôles de sécurité supplémentaires

- ✅ Les 28 tables publiques ont RLS activée ; aucun privilège direct n'est accordé à `anon` sur les tables publiques.
- ✅ Les tables de rôles, permissions, invitations et membres sont en lecture seule pour les utilisateurs authentifiés ; les droits de gestion des établissements et paramètres restent soumis à la RLS.
- ✅ Les tests SQL de sécurité des phases 1, 2 et 3 passent après le durcissement des privilèges.

## Points d'attention actifs

- ⚠️ Le contrôle Supabase Preview continue de renvoyer `Remote migration versions not found in local migrations directory`. En revanche, la vérification manuelle de la base principale confirme 31 versions distantes / 31 fichiers locaux, sans écart. Le contrôle automatique pointe vers un projet Supabase Preview séparé auquel les outils actuels n'ont pas accès ; il reste à reconnecter ou corriger ce projet de prévisualisation.
- ⚠️ Supabase Auth signale que la protection contre les mots de passe compromis est désactivée. Le projet est sur le plan Free ; cette fonction est réservée au plan Pro et supérieur. Aucun passage au plan payant n'a été effectué.
- ⚠️ Supabase signale 16 fonctions SECURITY DEFINER exécutables par les utilisateurs authentifiés. L'audit SQL confirme que les 18 fonctions SECURITY DEFINER du schéma public utilisent un `search_path` vide, qu'aucune n'est exécutable par `anon` ou `PUBLIC`, et que les RPC exposées sont protégées par les permissions métier. Ne pas les supprimer sans remplacer les parcours d'écriture.
- ℹ️ Les index signalés « unused » sont normaux dans une base avec très peu de trafic/données. Ne pas les supprimer uniquement sur cette base.
- ⚠️ Le parcours Auth réel par e-mail et les tests E2E multi-tenant ne sont pas encore validés.
- ⚠️ Vercel refuse actuellement de créer de nouveaux déploiements : limite Hobby de plus de 100 déploiements par jour, avec réessai dans 24 h. La production reste sur `fd0dcdd` ; aucun changement de forfait n'a été effectué.


## Nouvelle exigence produit — Analyses visuelles immersives (12 décembre 2026)

- 🔄 Première intégration sur la page Rapports financiers, dans la branche `feature/analytics-visualizations` :
  - courbe d'évolution interactive des encaissements ou des dépenses ;
  - diagramme circulaire de répartition des ventes, factures, autres revenus et dépenses ;
  - barres comparatives et valeurs au survol ;
  - intervalles calculés à partir des données réelles de la période, sans données de démonstration ;
  - respect du périmètre établissement / tous les établissements accessibles et des permissions existantes.
- 🔄 Clients : indicateurs réels du portefeuille (total, actifs, particuliers et entreprises) et diagramme de répartition par type, à partir des fiches de l'entreprise.
- 🔄 Ventes : indicateurs de volume, ventes finalisées, brouillons, encaissements et diagramme des statuts, limités à l'établissement actif et aux 50 ventes récentes chargées.
- ⬜ Étendre les visualisations aux ventes, budgets, RH et abonnements, après vérification des données et permissions disponibles.
- ⬜ Ajouter comparaisons de périodes, filtres rapides, export PDF/Excel et analyses DailyFlow AI.
- ⚠️ Vérifier lint, TypeScript, tests et build avant fusion. Le déploiement Vercel reste soumis à la limite de déploiements Hobby déjà signalée ; ne pas lancer de déploiement de test inutile.

## Nouvelle exigence produit — Expérience visuelle et confort d'utilisation (12 décembre 2026)

- 🔄 Identité visuelle : faire du violet DailyFlow la couleur principale, avec des nuances lavande, des surfaces claires et un mode sombre violet profond.
- ✅ Première harmonisation du thème global dans `src/app/globals.css` : variables de couleurs clair/sombre et première série de couleurs de graphiques orientées violet.
- ✅ Interactions globales plus douces : transitions sur liens et commandes, retour tactile discret, focus clavier visible et défilement fluide.
- ✅ Classes réutilisables `df-card`, `data-df-card` et `df-page-enter` pour enrichir progressivement cartes et pages sans imposer d'animation lourde.
- ✅ Respect de `prefers-reduced-motion` pour les personnes qui préfèrent limiter les animations.
- ⬜ Appliquer progressivement ces classes et états aux composants communs (navigation, cartes KPI, formulaires, tableaux, fenêtres modales et menus) après inspection de chaque composant.
- ⬜ Vérifier le rendu clair/sombre et mobile sur les écrans principaux, puis corriger les contrastes et les zones tactiles.
- ⚠️ Garder les animations courtes et utiles : aucune animation permanente ou décorative qui ralentit la navigation.

## Nouvelle exigence produit — Promotions (12 décembre 2026)

- ✅ Le propriétaire du produit confirme que DailyFlow doit gérer les deux familles de promotions.
- 🔄 **Promotions commerciales des entreprises** : première interface intégrée dans Paramètres → Promotions, avec données isolées par organisation et ciblage de plusieurs établissements.
  - ✅ Migration SQL préparée pour les tables `organization_promotions` et `organization_promotion_locations`, avec clés étrangères composites, contraintes, index et RLS.
  - ✅ Permission dédiée `promotions.manage` attribuée aux rôles owner/admin et vérifiée côté serveur/RLS.
  - ✅ Permission distincte `promotions.read` attribuée aux rôles owner/admin/manager/viewer ; consultation séparée de la gestion.
  - ✅ RPC transactionnelle de création : la promotion et ses établissements ciblés sont enregistrés ensemble, avec validation des dates, montants, codes et appartenance des établissements.
  - ✅ Formulaire : nom, description, code facultatif, pourcentage/montant fixe, dates, commande minimum, plafond d'utilisations et ciblage de tous ou certains établissements.
  - ✅ Liste des promotions réelles, affichage du statut et des conditions ; les créations restent en brouillon.
  - ⬜ Tests SQL/RLS sur environnement isolé et tests d'interface ; la branche Supabase isolée n'est pas disponible sur le forfait actuel.
  - ✅ Édition des promotions en brouillon ou suspendues via une page dédiée, avec validation serveur et RPC transactionnelle.
  - ✅ Archivage des promotions en brouillon/suspendues et suspension des promotions actives via RPC sécurisée.
  - ⬜ Activation volontaire et ciblage produits/catégories : restent bloqués jusqu’à l’intégration du moteur de remises et du registre des utilisations.
  - ⚠️ Aucune remise n'est appliquée aux ventes tant que le calcul sécurisé et l'enregistrement atomique de la remise ne sont pas intégrés au flux de vente.
- ⬜ **Promotions sur les abonnements DailyFlow** : gestion distincte dans un espace d'administration de la plateforme, réservé aux administrateurs Global Flow Core IX ; jamais dans les paramètres des entreprises clientes.
  - Codes promotionnels, réduction en pourcentage ou montant fixe, formules éligibles, période de validité et plafond d'utilisations.
  - Prévoir les règles d'éligibilité et la traçabilité des utilisations.
  - L'application réelle à un abonnement attend l'activation du système de facturation et des paiements ; ne pas afficher de remise comme appliquée tant qu'elle n'a pas été confirmée côté serveur.
- ⚠️ Les promotions clients et les promotions DailyFlow sont deux domaines séparés : tables, autorisations et interfaces distinctes. Aucune table ni migration n'a encore été créée pour cette fonctionnalité.


## Avancement technique — Promotions commerciales (13 décembre 2026)

- ✅ Première migration préparée dans GitHub : `supabase/migrations/20261213120000_organization_promotions.sql`.
- ✅ Tables `organization_promotions` et `organization_promotion_locations`, index de codes par organisation, contraintes de dates/remises et clés étrangères composites garantissant que les établissements ciblés appartiennent à la même entreprise.
- ✅ RLS activée et accès limité à la permission existante `members.manage` pour cette première étape. Une permission dédiée `promotions.manage` devra être ajoutée proprement au catalogue des rôles avant l'ouverture plus large de la fonctionnalité.
- ⚠️ Migration commitée dans la branche de développement GitHub uniquement ; non appliquée à Supabase, car la branche Supabase isolée nécessite le forfait Pro ou supérieur.
- ⬜ Étape suivante : tests SQL sur environnement isolé, permission dédiée, actions serveur et interface Paramètres. Ne pas appliquer sur la base de production.


## Avancement technique — Interface des promotions (13 décembre 2026)

- ✅ Page `/settings/promotions` créée et accessible depuis Paramètres.
- ✅ Action serveur protégée par `promotions.manage`; la création passe par une RPC transactionnelle et ne fait pas d'écriture directe depuis le navigateur.
- ✅ Une promotion nouvellement créée reste en brouillon : aucune remise n'est appliquée à une vente.
- ⚠️ Les deux migrations SQL sont enregistrées dans la branche GitHub, mais pas appliquées à Supabase. L'environnement Supabase de développement isolé reste bloqué par l'exigence du plan Pro.
- ⬜ Exécuter les tests de migration, RLS et parcours utilisateur sur un environnement isolé avant tout déploiement.


## Avancement technique — Cycle de vie des promotions (13 décembre 2026)

- ✅ Page de modification `/settings/promotions/[promotionId]/edit` ajoutée pour les promotions en brouillon ou suspendues.
- ✅ Mise à jour atomique des informations et du ciblage multi-établissements par RPC avec vérification d'organisation et de permission.
- ✅ Archivage des promotions en brouillon/suspendues ; suspension réservée aux promotions actives.
- ⚠️ Activation non proposée : les promotions restent inapplicables aux ventes tant que le calcul de remise sécurisé et le registre des utilisations ne sont pas prêts.
- ⬜ CI, tests RLS et tests fonctionnels à valider. Les migrations restent non appliquées à Supabase.


## Administration plateforme Global Flow Core IX — fondations (13 décembre 2026)

- ✅ Table globale `platform_admins` distincte des membres et rôles des organisations clientes.
- ✅ Niveaux d'accès séparés : `super_admin`, `billing_admin`, `support_admin`.
- ✅ Les utilisateurs authentifiés ne peuvent ni créer, ni modifier, ni révoquer les administrateurs plateforme ; l'attribution initiale doit être faite par un opérateur de confiance avec les privilèges de propriétaire de base.
- ✅ RPC de lecture limitée au niveau d'accès du compte connecté ; aucun accès à la liste complète des administrateurs.
- ✅ Console indépendante `/admin/promotions`, avec vérification de session et de l'identité plateforme côté serveur.
- ✅ Création des campagnes d'abonnement en brouillon, réservée à `super_admin` et `billing_admin`, avec contrôle SQL des plans, codes, montants et dates.
- ⚠️ Les migrations et la console sont préparées dans la branche de développement ; les migrations ne sont pas appliquées à Supabase.
- ⬜ Provisionner le premier compte `super_admin` après confirmation de l'identité Auth à autoriser, via procédure opérateur contrôlée.
- ⬜ Ajouter l'audit des actions d'administration, l'édition/suspension/archivage des campagnes et les tests RLS.
- ⬜ Intégrer le prestataire de paiement, les événements de confirmation et le registre idempotent des utilisations avant toute activation ou réduction facturée.

## Promotions des abonnements — prérequis

- 🔄 **Promotions des abonnements DailyFlow** : conception fonctionnelle enregistrée dans `docs/architecture/platform-subscription-promotions.md`. La future administration est réservée aux administrateurs plateforme Global Flow Core IX, avec codes, plans éligibles, périodes, plafonds d'utilisation et journal des redemptions.
  - ⬜ Définir l'identité administrateur plateforme distincte des rôles d'entreprise.
  - ⬜ Choisir le prestataire et le parcours de paiement/facturation avant tout calcul et enregistrement de remise.
  - ⬜ Développer la console plateforme, les RPC sécurisées et le journal idempotent après validation de ces dépendances.

## Mise à jour — Fondations, établissements et retours DailyFlow (13 décembre 2026)

- ✅ Onglet « Établissements » ajouté à la navigation principale et à la navigation mobile.
- ✅ Bascule entre les établissements auxquels le membre a réellement accès ; contrôle côté serveur de l'organisation et de l'appartenance au site.
- 🔄 Formulaire privé « Votre avis sur DailyFlow » dans Paramètres, réservé aux propriétaires et administrateurs.
  - ✅ Catégories, note de 1 à 5 et message validé.
  - ✅ Enregistrement prévu via RPC sécurisée dans `dailyflow_product_feedback`, sans accès direct aux tables depuis le navigateur.
  - ⬜ Migration de feedback non appliquée à Supabase : la création d'une branche isolée est bloquée par le forfait actuel. Ne pas appliquer cette migration à la base principale sans validation et plan de déploiement.
  - ⬜ Adresse centrale de réception et variables Resend à configurer lorsque le propriétaire les communiquera. Aucun e-mail de notification n'est encore garanti.
- 🔄 Tests CI : ESLint et TypeScript passent sur le dernier contrôle ; un test Vitest avait échoué car le slug `locations` manquait dans la liste attendue. Correction enregistrée dans la branche ; relancer et confirmer la suite complète (tests et build).
- ⚠️ Vercel Hobby a bloqué les nouveaux déploiements par limite de fréquence. Ne pas multiplier les déploiements de prévisualisation ; attendre la levée de la limite.
- ⚠️ La rubrique « Avis des clients » (`/settings/feedback`) est une fonctionnalité distincte destinée aux clients des entreprises ; elle doit être conservée. « Votre avis sur DailyFlow » est le canal privé des gérants vers l'équipe DailyFlow.
- ⚠️ PR #61 reste en brouillon, non fusionnée. Aucun déploiement en production ni changement de base de production effectué.


## Sécurité employeur / employés et prévention des détournements (13 décembre 2026)

- ✅ Exigence produit formalisée : l'employeur propriétaire conserve le contrôle de l'entreprise ; les employés ont des droits limités au rôle, aux permissions et aux établissements attribués.
- ✅ Abonnements et facturation réservés au propriétaire côté serveur ; les rôles admin/manager ne reçoivent aucun accès implicite aux abonnements.
- ✅ Vérification explicite owner/admin ajoutée à l'action serveur de création d'établissement.
- ✅ Principes et matrice d'accès documentés dans `docs/security/employer-employee-access-and-fraud-controls.md`.
- ⬜ Compléter les permissions granulaires configurables par le propriétaire, sans possibilité d'auto-élévation ni de modification du rôle owner.
- ⬜ Définir les quotas d'utilisation employés par formule et rôle ; aucun quota numérique n'est inventé ou activé sans décision produit.
- ⬜ Implémenter journal d'audit append-only et contrôles spécifiques pour remises, annulations, remboursements, dépenses, caisse, exports et corrections de stock.
- ⬜ Ajouter séparation des tâches / double validation pour les opérations financières à risque, avec seuils configurables par le propriétaire.
- ⬜ Ajouter et réussir les tests négatifs d'accès employé aux abonnements, aux paramètres sensibles, aux établissements non attribués et aux actions financières non autorisées.
- ⚠️ Ces changements sont sur la branche de travail uniquement ; ne pas fusionner ni déployer en production sans validation.


## Renforcement RLS — contrôle exclusif du propriétaire (13 décembre 2026)

- ✅ Vérification en lecture seule des politiques actives Supabase : les policies `owners and admins can update organizations`, `managers can create locations` et `managers can update locations` permettaient aux admins de modifier directement l'identité de l'entreprise et la structure des établissements via l'API.
- ✅ Server Actions et interface ajustées : identité de l'entreprise et création/modification des établissements réservées au rôle owner.
- ✅ Migration préparée `20261213160000_owner_only_business_structure.sql` : politiques RLS d'UPDATE organisations, INSERT/UPDATE établissements réservées au propriétaire légal ; helper de limite de création aligné sur cette règle.
- ⚠️ Migration uniquement dans GitHub ; non appliquée à Supabase. Ne pas prétendre que la protection RLS est active avant son application contrôlée et les tests négatifs.
- ⬜ Tester avec deux comptes distincts : owner autorisé ; admin, manager, employee et viewer refusés en écriture directe API ; vérifier que les opérations métier déléguées restent possibles.

- 🔒 Complément à la migration `20261213160000_owner_only_business_structure.sql` : la lecture de `organization_subscriptions` est également réservée au propriétaire légal (auparavant tous les membres actifs pouvaient lire la ligne d'abonnement via RLS).


## Nouvelle exigence — confidentialité et espace employé simplifié (13 décembre 2026)

- 🔄 Concevoir un tableau de bord employé séparé du tableau de bord employeur.
- ⬜ Masquer et bloquer côté serveur/RLS/API les données personnelles privées du propriétaire, les données bancaires et d'abonnement, ainsi que le chiffre d'affaires global, les revenus, bénéfices, marges, dépenses, trésorerie, budgets, prévisions et rapports financiers.
- ⬜ Donner à l'employé une vue opérationnelle simple : ventes à traiter/consulter selon son poste, stocks et alertes, tâches, consignes, notifications et signalements.
- ⬜ Autoriser le total d'une vente individuelle uniquement si nécessaire à son traitement ; ne jamais exposer les totaux cumulés de l'entreprise dans l'espace employé.
- ⬜ Faire passer les remises exceptionnelles, annulations, remboursements, corrections de stock et autres opérations sensibles par une validation autorisée et un journal d'audit.
- ⬜ Ne pas accorder de droits financiers automatiquement aux responsables/admins ; permission financière explicite requise.
- ⬜ Simplifier les menus par rôle et différer les fonctions avancées inutiles aux employés débutants, sans supprimer les outils nécessaires à l'employeur.
- ⬜ Ajouter des tests négatifs sur URL directe, API, recherche, exports et assistant IA pour vérifier l'absence de fuite des données confidentielles.
- ⚠️ Cette exigence est documentée et planifiée ; elle n'est pas encore entièrement appliquée dans l'interface, les Server Actions et les politiques RLS.


## DailyFlow Connect — première fondation technique (13 décembre 2026)

- ✅ Navigation « DailyFlow Connect » déjà présente dans le menu de l'application.
- ✅ Migrations préparées dans la branche de développement :
  - 20261213170000_dailyflow_connect.sql : espaces de communication, membres, messages, accusés de lecture, sondages, options, votes, RLS et RPC de création d'espace.
  - 20261213171000_dailyflow_connect_rls_recursion_fix.sql : fonction de contrôle d'appartenance qui évite les policies RLS récursives.
  - 20261213172000_dailyflow_connect_notifications_polls.sql : notifications internes, création de sondage et résultats agrégés ; votes individuels privés.
  - 20261213173000_dailyflow_connect_notification_grants.sql : les membres peuvent uniquement marquer leurs notifications comme lues.
- 🔄 Périmètre initial retenu : annonces/groupes, messages texte, sondages non anonymes à choix unique et notifications dans l'application.
- ⬜ Relier la page /connect aux tables et RPC, construire les formulaires de création d'espace, d'envoi de message et de sondage.
- ⬜ Ajouter les tests SQL/RLS négatifs multi-entreprises et multi-établissements, tests de clôture et confidentialité des votes.
- ⬜ Ajouter signalement/modération et politique de conservation avant ouverture générale.
- ⚠️ Les migrations sont uniquement sur la branche GitHub ; elles ne sont pas appliquées au projet Supabase actif. La page Connect n'est pas encore opérationnelle. Aucun déploiement ni fusion en production.

- 🔄 Interface `/connect` reliée aux tables : liste des espaces accessibles, création d'espace pour `members.manage`, messages texte, création de sondages, vote unique, résultats agrégés après vote et notifications à marquer comme lues.
- ⚠️ Cette interface est enregistrée dans la branche mais pas validée par un build CI ; elle dépend de l'application préalable des migrations Connect. Les accusés de lecture des messages ne sont pas encore présentés dans l'interface.

- 🔄 Accusés de lecture : action serveur qui enregistre la lecture des messages reçus et affichage de l'état « Lu » lorsqu'un membre a confirmé la lecture d'un message.
