# Sécurité des comptes employeur et employé

## Principe non négociable

DailyFlow protège l'entreprise de son propriétaire. Un compte employé n'est jamais équivalent au compte employeur. L'accès suit le principe du moindre privilège : un membre ne reçoit que les droits indispensables à ses tâches, sur les établissements qui lui sont attribués.

Les contrôles doivent être appliqués côté serveur et dans Supabase RLS/RPC. Masquer un bouton dans l'interface ne constitue jamais une protection suffisante.

## Matrice des responsabilités

| Domaine | Propriétaire (employeur) | Administrateur / responsable | Employé |
|---|---|---|---|
| Abonnement, facturation, paiement, changement de formule | Accès complet | Aucun accès par défaut | Aucun accès |
| Ajouter/supprimer des établissements | Autorisé | Selon délégation explicite | Interdit par défaut |
| Inviter, désactiver et gérer les membres | Autorisé | Selon permission attribuée | Interdit par défaut |
| Attribuer des rôles et permissions | Autorisé | Seulement dans le périmètre délégué, sans élévation | Interdit |
| Ventes et encaissements | Autorisé | Selon permissions | Selon permissions et établissement |
| Remboursements, annulations, remises exceptionnelles | Autorisé | Permission dédiée et journalisation | Interdit par défaut ou validation supérieure |
| Stocks, corrections, transferts | Autorisé | Selon permissions | Opérations limitées, ajustements sensibles soumis à validation |
| Dépenses, trésorerie, comptes bancaires | Autorisé | Lecture ou saisie selon délégation ; validation financière séparée | Aucun accès aux comptes bancaires ni validation des paiements |
| Rapports, exports et données sensibles | Autorisé | Selon permissions | Vue limitée aux besoins du poste |
| Paramètres juridiques, pays, devise, identité | Autorisé | Pas d'accès par défaut | Interdit |
| Retours privés sur DailyFlow | Autorisé | Selon règle dédiée | Pas d'accès par défaut |

Les permissions d'administration opérationnelle ne donnent jamais implicitement accès aux abonnements, aux moyens de paiement ou à la propriété de l'entreprise. Les rôles admin/manager sont des rôles de travail, pas des propriétaires.

## Limites d'utilisation des employés

- Chaque compte employé est rattaché à une entreprise, à un ou plusieurs établissements attribués et à un rôle.
- Les modules, actions et données accessibles sont limités par les permissions effectives et le périmètre d'établissement.
- Les limites quantitatives (opérations, exports, usage IA, etc.) doivent être définies par formule et par type de rôle, puis appliquées côté serveur. Ne pas inventer de quotas numériques avant décision produit.
- Les limites d'abonnement s'appliquent à l'entreprise ; elles ne donnent pas aux employés le droit de consulter ou modifier la facturation.
- Un employé ne peut pas créer une entreprise, inviter un membre, s'accorder un rôle, élargir ses établissements ou modifier les paramètres de facturation sans permission explicitement vérifiée.

## Protections anti-fraude à intégrer

1. Journal d'audit append-only : acteur, entreprise, établissement, action, objet, date, valeur avant/après et motif pour toute action sensible.
2. Séparation des tâches : la personne qui saisit une dépense ou demande un remboursement ne doit pas pouvoir valider seule les opérations à risque au-delà des seuils définis par le propriétaire.
3. Contrôle des remises, annulations, remboursements, sorties de stock et corrections d'inventaire avec permissions dédiées, limites et historique.
4. Réconciliation des encaissements et mouvements de caisse ; aucun employé ne peut modifier ou supprimer l'historique financier.
5. Export et consultation des données sensibles limités ; journaliser les exports.
6. Révocation immédiate des sessions et accès lors de la désactivation d'un membre.
7. Vérifier les permissions dans chaque Server Action, RPC et policy RLS ; refuser par défaut en cas d'erreur ou d'absence de permission.
8. Les opérations financières sensibles devront être idempotentes et protégées contre les doubles validations.

## État de l'implémentation constaté dans cette branche

- Le parcours d'invitation des employés est limité à l'invitation par un owner/admin ; le rôle owner ne peut pas être attribué via l'invitation.
- L'affectation des membres à des établissements est limitée aux owner/admin et la bascule d'établissement filtre les sites accessibles.
- La gestion des promotions est protégée par permissions dédiées.
- La page d'abonnement est désormais réservée au rôle owner côté serveur.
- La création d'établissement vérifie explicitement le rôle owner/admin côté serveur.
- La page des permissions reste actuellement une vue du catalogue et des rôles ; l'édition de permissions personnalisées n'est pas encore disponible.
- Les quotas numériques propres aux employés ne sont pas encore implémentés.
- L'audit financier append-only, les validations à deux personnes et les contrôles anti-détournement restent à développer et tester.
- Les migrations récentes liées aux retours et promotions ne sont pas appliquées à la base Supabase active. Aucun déploiement production n'est effectué par ce document.

## Critères obligatoires avant ouverture

- Tests négatifs : un employé ne peut pas atteindre les routes ni appeler directement les actions d'abonnement, de facturation, de gestion des membres, de permissions ou d'établissement.
- Tests multi-tenant : aucun membre ne peut lire ou modifier les données d'une autre entreprise.
- Tests multi-établissements : aucune opération hors des établissements attribués.
- Tests de rôles : owner, admin, manager, employee et viewer vérifiés séparément.
- Tests financiers : remises, annulations, remboursements, dépenses, encaissements et mouvements de stock vérifiés avec audit.


## Confidentialité renforcée — vue employé (nouvelle exigence produit)

### Informations qui restent privées à l'employeur

Par défaut, un employé ne peut pas consulter :
- les données personnelles privées du propriétaire (coordonnées personnelles, documents d'identité, adresse privée) ;
- les coordonnées bancaires, moyens de paiement, factures d'abonnement et informations de facturation de l'entreprise ;
- le chiffre d'affaires global, les revenus, les bénéfices, les marges, les dépenses, la trésorerie, les budgets, les prévisions et les rapports financiers ;
- les résultats consolidés de plusieurs établissements ;
- les paramètres juridiques, fiscaux, contractuels et stratégiques de l'entreprise.

Cette interdiction s'applique aussi aux recherches, exports, tableaux de bord, API, assistant IA et liens directs, pas seulement aux menus masqués. Un rôle de responsable ne donne pas automatiquement accès aux finances : l'employeur doit accorder une permission financière explicite.

### Espace de travail simple pour l'employé

La vue employé doit privilégier les tâches quotidiennes :
- consulter les ventes et opérations de son établissement dans la limite de son poste ;
- enregistrer ou suivre une vente si sa fonction l'exige ; voir le détail et le total de la transaction qu'il traite pour servir le client, sans voir le chiffre d'affaires cumulé de l'entreprise ;
- consulter les quantités de stock et les alertes utiles à son établissement ;
- signaler une rupture, une anomalie, une erreur de caisse ou un incident ;
- consulter ses tâches, consignes, notifications et actions qui le concernent ;
- consulter l'historique opérationnel nécessaire, sans exposer les données financières confidentielles ;
- demander une validation à un responsable pour une remise exceptionnelle, une annulation, un remboursement, une correction de stock ou une autre opération sensible.

Le tableau de bord employé ne doit afficher aucun montant de chiffre d'affaires global, graphique de revenus, bénéfice, marge, dépenses ou comparaison financière. Il peut afficher des indicateurs opérationnels non financiers (tâches à faire, alertes de stock, ventes à traiter, opérations en attente) et, si nécessaire au poste, le nombre d'opérations traitées par l'employé sans agrégation financière.

### Tableau de bord par niveau

- **Employeur / propriétaire** : vue complète de l'entreprise, finances, chiffre d'affaires, rapports, établissements, abonnements et permissions.
- **Administrateur / responsable** : vue opérationnelle des établissements et équipes délégués ; aucune donnée financière ou personnelle privée sans permission explicite.
- **Employé** : interface simplifiée centrée sur ventes à traiter, stocks, tâches, alertes et signalements ; pas de chiffre d'affaires global ni de finances.
- **Consultation** : uniquement les pages et données explicitement autorisées, en lecture seule.

### Simplicité et fonctions à différer

Pour éviter de surcharger les débutants, l'interface employé masque les outils avancés non nécessaires à son poste. Les fonctions avancées (rapports financiers détaillés, budgets, paie, exports massifs, configuration, abonnements et gestion des permissions) restent réservées aux profils autorisés. Les opérations rares ou risquées passent par une demande de validation plutôt que par une action directe.

Ne pas supprimer les données ni les fonctions métier utiles à l'employeur : simplifier l'interface par rôle et différer les fonctions non essentielles. Toute permission doit être refusée par défaut et vérifiée côté serveur et RLS/RPC.

### Tests obligatoires avant activation

- Un employé ne voit aucun chiffre d'affaires agrégé, bénéfice, marge, dépense, budget, trésorerie ou rapport financier, même via URL directe, API, recherche, export ou assistant IA.
- Un employé ne peut pas lire les données personnelles privées de l'employeur ni ses informations bancaires/abonnement.
- Un employé ne voit que les ventes et stocks des établissements qui lui sont attribués.
- Le total d'une transaction individuelle peut être visible uniquement lorsque cela est nécessaire au traitement de cette vente ; cela ne doit jamais révéler les totaux cumulés de l'entreprise.
- Un responsable ne reçoit pas automatiquement les droits financiers ou les droits de propriétaire.
- Les actions sensibles sont journalisées et soumises à validation selon les permissions.
- Les écrans et menus changent selon le rôle, mais les mêmes restrictions sont testées côté serveur et base de données.


### Première correction d'interface réalisée sur la branche

- Le tableau de bord vérifie désormais `finance.read` et `sales.read` avant même de charger les agrégats financiers. Sans ces droits, il affiche un espace opérationnel sans chiffre d'affaires ni indicateur financier.
- La page Ventes masque désormais les cartes de montants cumulés, la valeur agrégée des ventes finalisées et les colonnes Total/Payé de l'historique lorsque `finance.read` n'est pas accordé.
- **Limite importante :** ces changements protègent l'affichage de l'interface. Ils ne remplacent pas encore le durcissement des accès directs aux colonnes/API/RPC dans Supabase. Les montants nécessaires à l'encaissement d'une transaction précise peuvent encore être utilisés par le parcours de caisse autorisé. Les tests et contrôles RLS/API restent obligatoires avant lancement.
