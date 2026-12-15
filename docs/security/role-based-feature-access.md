# Matrice d'accès par grade et affichage conditionnel

## Objectif
Chaque membre ne voit que les modules et actions autorisés par son rôle dans l'organisation active. Un module sans droit de lecture est absent de la navigation desktop et mobile et sa route directe est refusée. Les contrôles serveur et RLS restent obligatoires : masquer un lien n'est jamais une mesure de sécurité suffisante.

## Principes de sécurité
- Les droits sont évalués pour le membre, l'organisation et l'établissement actifs.
- Le propriétaire légal conserve le contrôle complet de l'organisation.
- Les administrateurs et managers ne reçoivent aucun droit implicite sur les données financières ou personnelles.
- Les permissions de lecture, création, modification, suppression, validation et export sont distinctes.
- Les données retournées doivent être limitées aux champs autorisés ; ne jamais envoyer au navigateur un chiffre d'affaires ou des données personnelles qu'un rôle ne peut pas consulter.
- Toute Server Action, Route Handler et requête Supabase doit revalider les droits côté serveur/RLS.
- Un changement de rôle ou de permissions doit être pris en compte à la requête suivante et invalider les caches pertinents.

## Grades de départ
| Grade | Base |
|---|---|
| Propriétaire | Tous les modules et toutes les actions, y compris finances, paramètres, membres et établissements. |
| Administrateur | Gestion déléguée explicitement par le propriétaire ; aucun accès financier/personnel implicite. |
| Responsable / manager | Outils opérationnels attribués et supervision des activités de ses établissements. |
| Employé | Outils strictement nécessaires au poste, sans accès aux paramètres d'entreprise, abonnements, finances ni données personnelles des autres membres par défaut. |
| Consultation | Lecture seule des seuls modules et champs expressément accordés. |

Ces grades sont des profils de départ, pas des permissions irrévocables : le propriétaire peut créer des rôles personnalisés et ajuster les droits sans pouvoir se retirer son propre accès propriétaire.

## Granularité attendue
Pour chaque module, configurer séparément : consulter (*.read), créer (*.create), modifier (*.update), supprimer/archiver (*.delete), valider/annuler (*.approve, *.void) et exporter (*.export) lorsque pertinent.
Modules : tableau de bord, ventes, produits, catégories, stocks, clients, fournisseurs, rapports, factures, devis, finances, dépenses, revenus, budgets, établissements, membres/employés, permissions, notifications, DailyFlow Connect, paramètres, promotions, avis clients et abonnements.

## Confidentialité commerciale et RH
- Les employés n'ont pas accès au chiffre d'affaires global, aux marges, bénéfices, trésorerie, dépenses, revenus, budgets, rapports financiers ni aux abonnements par défaut.
- Le tableau de bord employé est opérationnel : tâches/alertes, ventes autorisées, niveaux de stock et actions récentes. Aucun KPI financier agrégé ne doit être transmis.
- Les fiches personnelles et coordonnées des autres employés sont masquées sauf permission RH explicite.
- Les journaux d'activité ne montrent que les événements utiles au rôle et ne révèlent pas de montants confidentiels.

## Interface attendue
- Navigation desktop, menu mobile et raccourcis affichent uniquement les modules ayant le droit de lecture.
- Une URL non autorisée retourne une 404 ou une redirection sûre sans révéler l'existence ou le contenu du module.
- Les boutons/actions d'une page sont conditionnés par les permissions de l'action.
- Une page n'est pas chargée puis masquée côté client : le contrôle se fait avant lecture des données.

## Écran de gestion des droits
Dans Paramètres / Permissions, le propriétaire voit la liste des membres et leur grade, une matrice modules/actions, des profils prédéfinis modifiables et des rôles personnalisés, les établissements autorisés, un aperçu de l'application par rôle sans usurper une session réelle, et un historique des changements (qui, quoi, quand).

## Migration et livraison
1. Auditer les politiques RLS, Server Actions, pages et requêtes sensibles existantes.
2. Ajouter un catalogue stable de permissions granulaires et les tables de rôles personnalisés/attributions avec contraintes organisationnelles.
3. Créer des helpers serveur centralisés et une garde de route avant toute lecture de données.
4. Filtrer la navigation côté serveur pour desktop et mobile.
5. Adapter chaque page, action et requête pour ne charger que les champs autorisés.
6. Ajouter des tests positifs et négatifs par grade, organisation et établissement, y compris accès direct aux URL et appels RPC.
7. Ne pas appliquer les migrations à la base Supabase active avant validation isolée et explicite.

## État réel et limites
La navigation desktop/mobile et plusieurs gardes serveur sont déjà filtrées par les permissions effectives sur la branche de développement. Cela ne signifie pas que toute la sécurité est terminée : les contrôles RLS et toutes les Server Actions doivent encore être audités module par module, et les nouveaux profils ne sont pas actifs tant que la migration n'a pas été appliquée et testée dans une base isolée.

## État d'implémentation — branche integration/phase-1-foundations

- Un catalogue de permissions de lecture et de gestion par module est ajouté dans la migration `20261213180000_granular_role_module_permissions.sql`.
- Les rôles standards reçoivent des profils de départ prudents : les employés ont les écrans opérationnels (ventes, produits, catégories, stocks, établissements, Connect et notifications), sans tableau de bord global, finances, abonnements, rapports, données clients ou RH.
- L'administrateur et le responsable ont des droits opérationnels plus larges, mais les montants financiers, tableaux de bord globaux, rapports financiers et abonnements restent réservés au propriétaire par défaut.
- La navigation ordinateur et mobile est filtrée à partir des permissions effectives.
- Des gardes serveur ont été ajoutées aux layouts et aux pages de modules pour masquer les routes non autorisées (réponse 404).
- Les actions de création de vente, finalisation/paiement, gestion de stock, catalogue, clients et fournisseurs, finance et RH vérifient leurs permissions côté serveur.
- L'écran Ventes ne charge plus les montants des ventes pour les rôles sans `finances.read`. Les coûts d'achat des produits ne sont chargés/affichés que pour les rôles autorisés à consulter les finances.

### Correctifs de cohérence ajoutés sur la branche

- La migration `20261214160000_reconcile_standard_role_permissions.sql` remplace les anciennes attributions globales des rôles admin/manager/employee/viewer au lieu de simplement ajouter des permissions. Elle retire notamment les anciens droits larges `finance.read`, `sales.manage` et `inventory.manage` qui ne correspondent plus au catalogue granulaire.
- Le profil employé conserve les actions opérationnelles de vente (`sales.create`, `sales.update`) et la lecture des produits, catégories et stocks. Il ne reçoit toujours pas `customers.read`, `finances.read`, `dashboard.read`, `employees.read` ou `subscription.read`.
- La migration `20261214161000_align_rpc_permission_codes.sql` aligne les RPC SECURITY DEFINER sur les permissions contrôlées par l'application : création de vente, finalisation, paiement, mouvement de stock et rapport financier. Elle échoue volontairement si la définition SQL attendue n'est pas présente.
- L'action serveur d'enregistrement d'un paiement exige maintenant à la fois `sales.update` et `finances.read`; le simple droit de traiter une vente ne révèle donc pas le droit d'enregistrer ou consulter un paiement.
- Des tests de régression vérifient la matrice par défaut et l'alignement des codes de permissions SQL/actions.

**Important :** ces correctifs sont uniquement dans GitHub. Ils ne prouvent pas encore l'état effectif de la base active et ne doivent pas être appliqués en production sans environnement isolé, vérification de chaque fonction et tests négatifs multi-rôles.

### Alignement des policies RLS — ajout sur la branche

- Migration `20261214162000_align_granular_rls_policies.sql` : remplace les anciens codes de permissions sur les policies produits, clients, fournisseurs, stocks et données financières par les codes granulaires `products.*`, `customers.*`, `suppliers.*`, `stock.read` et `finances.read`.
- Les lignes détaillées de vente et les paiements (`sale_items`, `sale_payments`) sont désormais prévus pour les seuls utilisateurs disposant de `sales.read`, `finances.read` et de l'accès à l'établissement.
- La page Ventes ne charge plus le nombre de lignes détaillées pour les rôles sans accès financier.
- Tests statiques ajoutés pour vérifier l'alignement des policies et le non-chargement des lignes détaillées par les profils opérationnels.
- Vérification SQL en lecture seule sur le projet actif : les anciennes policies utilisent effectivement les anciens codes ; les nouveaux correctifs sont donc nécessaires. Aucune policy n'a été modifiée sur le projet actif.

### Limite importante : confidentialité des colonnes

RLS filtre des lignes, pas des colonnes. L'audit des privilèges du projet actif montre que `authenticated` peut actuellement sélectionner directement les colonnes de montants de `sales`, les prix et totaux de `sale_items`, les montants de `sale_payments` et le coût d'achat `products.cost_minor`. Cacher ces champs dans React ne suffit donc pas à empêcher un appel direct à l'API.

La protection complète nécessite une étape supplémentaire : séparer les champs financiers des projections opérationnelles, limiter l'accès direct aux colonnes/tables sensibles et fournir des RPC financières protégées par `finances.read`. Les pages et actions qui utilisent ces champs doivent être adaptées. Ce point est un **blocage avant activation** et est détaillé dans `docs/security/role-permission-staging-test-plan.md`.

### À terminer avant activation réelle
- La migration est uniquement sur la branche GitHub ; elle n'a pas été appliquée à Supabase, car aucune branche de base isolée n'est disponible sur le forfait actuel. Ne pas considérer les nouveaux profils comme actifs dans la base tant que cette migration n'a pas été validée puis appliquée.
- Les permissions granulaires doivent encore être raccordées à toutes les actions restantes et aux politiques RLS de chaque table/RPC, puis testées avec des comptes distincts pour chaque rôle.
- L'écran Employés utilise désormais le même code `employees.read` que la navigation et la garde serveur ; la gestion des dossiers reste soumise à `hr.manage`.
- L'écran de configuration des permissions doit encore permettre au propriétaire de personnaliser les droits par rôle et établissement, avec journal d'audit.
- La prévisualisation Vercel est actuellement bloquée par la limite de builds du projet ; aucune validation de déploiement n'est annoncée.


## Personal dashboard customization

- Each authenticated user can save a private dashboard order and hidden-widget list in `user_interface_preferences`.
- The dashboard exposes only the widget set permitted by the user's current effective permissions. Financial widgets are not rendered for users without both `finances.read` and `sales.read`; the server action also filters submitted widget IDs against that role-specific allowlist.
- Shortcuts are generated from the modules the user can read. The dashboard layout editor is available only to users with `dashboard.read`.
- The migration `20261213210000_dashboard_layout_preferences.sql` extends the per-user preferences table. It remains pending until safely applied to a development Supabase database.

- Les raccourcis du tableau de bord sont personnalisables par utilisateur ; l'action serveur ne conserve que les modules actuellement autorisés. Une sélection vide masque tous les raccourcis sans modifier les permissions.
