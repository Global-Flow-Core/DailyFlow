# DailyFlow — Module Objectifs

Date : 15 décembre 2026  
Branche de développement : `integration/phase-3-finance-admin`

## Première version livrée en développement

- Module « Objectifs » ajouté au groupe Pilotage de la navigation.
- Objectifs rattachés à l'entreprise et à l'établissement actif.
- Cinq modes de suivi :
  - Manuel : un responsable autorisé met à jour la progression.
  - Nombre de ventes validées sur la période.
  - Chiffre d’affaires réalisé à partir des ventes validées, dans la devise de référence.
  - Plafond de dépenses sur la période, avec indicateur de dépassement.
  - Stock disponible d’un produit précis, en tenant compte des quantités réservées.
- Cible, unité, description, dates de début et échéance.
- Barre de progression, statut atteint/en cours/en retard et indicateurs de synthèse.
- Un objectif manuel passe automatiquement à « atteint » lorsque la progression saisie atteint la cible.
- Les objectifs de ventes sont calculés à partir des ventes validées de la période ; aucun chiffre d'exemple n'est utilisé.

## Permissions

- Propriétaire : accès complet.
- Administrateur et responsable : lecture et gestion des objectifs par défaut.
- Employé et lecteur : lecture des objectifs.
- La lecture est limitée à l'organisation et à l'établissement autorisé.
- Les écritures passent par des RPC contrôlées ; aucune écriture directe sur la table n'est accordée aux clients.
- Les données financières et de stock ne sont visibles que si le membre possède aussi les permissions de domaine `finance.read`, `sales.read` et/ou `stock.read` correspondantes.
- Les métriques automatiques sont calculées par une RPC sécurisée qui renvoie uniquement la valeur de progression, sans exposer les lignes financières ou les mouvements de stock.
- Les objectifs financiers utilisent la devise de référence de l’entreprise et respectent les devises sans décimales (XOF/XAF).
- Les objectifs de stock sont rattachés à un produit suivi et utilisent automatiquement son unité.
- Les responsables peuvent attribuer un objectif actif à un compte membre actif de l'entreprise ou à une équipe.
- Les responsables peuvent retirer un membre d’une équipe ou archiver une équipe ; l’historique des affectations déjà réalisées est conservé.
- Un classement des performances est disponible pour les responsables et propriétaires, par établissement, selon le nombre d’objectifs attribués et atteints. Les objectifs partagés par une équipe sont comptés une seule fois par membre, sans double comptage si le même objectif lui est aussi attribué individuellement.
- Les classements par établissement et consolidé entreprise peuvent être filtrés sur les 7, 30 ou 90 derniers jours, ou depuis le début. La période se base sur la date d’attribution de l’objectif.
- Pour les périodes limitées, les résultats affichent aussi la comparaison avec la période précédente de même durée : volume attribué, volume atteint et évolution du taux de réalisation en points.
- L’historique des changements de progression, de statut et des objectifs est filtré par la même période. Les données financières détaillées ne sont jamais ajoutées au classement ; les permissions de chaque domaine restent appliquées.
- Les classements utilisent les affectations créées pendant la période et l’état actuel des objectifs concernés ; ils ne constituent pas encore une photographie historique quotidienne du taux à la fin de chaque période.
- Les objectifs communs multi-établissements créent un objectif enfant par établissement sélectionné ; la cible est exprimée par établissement et la progression reste distincte pour chaque site.
- La vue consolidée affiche uniquement les objectifs enfants autorisés par les permissions et les accès de l’utilisateur ; les données des sites inaccessibles ne sont pas incluses.
- Les équipes sont créées au niveau de l'organisation, puis composées de comptes membres actifs.
- Les objectifs attribués à une équipe déclenchent une notification personnelle pour chaque membre de cette équipe.
- Les affectations sont liées à `organization_members.user_id`, et non aux fiches RH `employees`.
- La liste des membres est fournie par une RPC sécurisée et n'est visible qu'aux utilisateurs disposant de `goals.manage`.
- Les affectations, notifications, équipes et historiques sont filtrés par les permissions de domaine de l’objectif ; un membre sans accès finance ou stock ne peut pas consulter les métadonnées de ces objectifs.
- L’ajout d’un membre à une équipe déjà affectée à un objectif vérifie également ses permissions avant de l’autoriser.
- Une notification personnelle est créée à chaque attribution et apparaît dans le centre de notifications existant.
- Un traitement planifié toutes les heures recalcule les objectifs automatiques de ventes, chiffre d’affaires, dépenses et stock ; il envoie les rappels trois jours avant l'échéance, les alertes de retard, d'objectif atteint et de dépassement de plafond de dépenses.
- Les rappels et alertes incluent les membres affectés directement et les membres des équipes affectées.
- Les objectifs automatiques de ventes sont recalculés par le traitement planifié et passent à « atteint » lorsque la cible est atteinte.
- Les alertes sont dédupliquées par objectif, destinataire et type.
- L’historique des objectifs est protégé par RLS et consultable par les utilisateurs disposant de `goals.read` sur l’établissement autorisé. Les écritures directes sont interdites ; les événements sont générés par des triggers privés.
- L'employé peut marquer sa notification d'objectif comme lue via une RPC sécurisée ; aucune écriture directe n'est autorisée.

## Fonctionnalités complémentaires ajoutées

- Révocation d'une affectation individuelle ou collective sans supprimer l'objectif ni son historique.
- Réattribution possible après révocation ; l'affectation active est recréée, la progression de l'objectif est conservée et la notification précédente est rouverte pour signaler la nouvelle attribution.
- Journal dédié des attributions et révocations, consultable par les responsables autorisés et protégé par RLS.
- Classement général de l’entreprise, consolidé sur tous les établissements accessibles au responsable, ainsi qu’un classement par campagne multi-établissements, avec filtrage des permissions de chaque domaine.
- Une affectation individuelle ou collective est refusée si le membre n’a pas accès à l’établissement concerné ; les classements excluent également les membres sans accès au site du but.
- Les membres d’équipe sont maintenant enregistrés en instantané au moment de l’affectation collective : un membre ajouté après l’affectation ne reçoit pas rétroactivement le crédit, et un membre retiré de l’équipe conserve son historique tant qu’il reste membre actif de l’entreprise. La table d’instantanés est inaccessible aux rôles clients, y compris en lecture, avec une politique RLS de refus explicite. Pour les affectations antérieures à cette migration, l’instantané initial reprend les membres encore présents dans l’équipe au moment de la migration ; les départs antérieurs ne peuvent pas être reconstitués rétroactivement.
- Déduplication du classement : un même objectif attribué à un membre individuellement et via une équipe ne compte qu'une seule fois.

## À développer ensuite

- Ajouter des objectifs de marge et de bénéfice net après définition des règles comptables et de calcul.
- Ajouter des objectifs de rotation de stock et de seuil de réapprovisionnement après validation des règles de stock.
- Étendre le classement aux périodes personnalisées et aux filtres temporels avancés.

## Environnement et validation

- Migrations `20261215250000_company_goals_foundation.sql` à `20261215540000_team_location_performance_comparisons.sql` appliquées à DailyFlow-Staging uniquement, y compris les nouvelles migrations de métriques, permissions d’affichage, protection des métadonnées et automatisation des objectifs financiers/stock.
- Vérification SQL complémentaire des notifications : RLS activé, lecture contrôlée, écritures directes refusées et RPC de lecture réservée aux utilisateurs authentifiés.
- Traitement planifié confirmé dans `cron.job` : actif, exécution chaque heure. Appel manuel de vérification effectué en staging.
- Vérification SQL des affectations : RLS activé, lecture authentifiée, écritures directes refusées, RPC refusées à `anon`, RPC autorisées à `authenticated`, `SECURITY DEFINER` et `search_path` vide.
- Vérification SQL des équipes : RLS sur les trois tables, écritures directes refusées, fonctions RPC sécurisées et accès authentifié contrôlé.
- Vérification SQL de l’historique : RLS activé, lecture autorisée, insertions/modifications directes refusées, triggers installés et fonction privée non exécutable par les clients.
- Vérification SQL des nouveaux objectifs automatiques : RPC sécurisée, accès `anon` refusé, droits authentifiés contrôlés, RLS des objectifs, affectations, notifications et historiques vérifié.
- Test réel en staging : un administrateur ayant accès aux stocks voit les objectifs de stock, mais ne voit pas les objectifs financiers sans permission finance ; l’affectation d’un objectif stock à son équipe est acceptée et l’affectation d’un objectif financier est refusée.
- Test réel en staging : création d’un objectif manuel, attribution individuelle et collective, classement sans double comptage, retrait d’un membre et archivage d’équipe vérifiés dans une transaction annulée.
- Test réel en staging : campagne multi-établissements créée pour deux sites, liens enfant créés et lectures RLS du parent et des deux établissements vérifiées dans une transaction annulée.
- Test réel en staging : attribution individuelle et collective, classement consolidé sans double comptage, révocation des deux affectations et journalisation des quatre événements vérifiés dans une transaction annulée.
- Test réel en staging : réattribution d’un objectif à un membre avec réouverture de la notification précédente vérifiée dans une transaction annulée.
- Test SQL de sécurité étendu : table d’historique des affectations sous RLS, écritures directes refusées, fonctions RPC réservées aux utilisateurs authentifiés et fonctions privées de trigger non exécutables par les clients.
- Classement général et classement par campagne calculés côté base, avec déduplication des affectations individuelles/collectives et exclusion des établissements non accessibles.
- Vérification de l’accès des membres aux établissements testée : un membre affecté à un site ne peut pas recevoir un objectif d’un autre site sans accès correspondant.
- Instantané historique des équipes protégé par RLS, sans accès direct client ; les trois classements utilisent la liste figée des destinataires de l’affectation.
- Vérifications SQL effectuées : RLS activé, lecture authentifiée autorisée, écritures directes refusées, RPC réservées aux utilisateurs authentifiés, fonctions SECURITY DEFINER avec `search_path` vide.
- Aucune modification de Supabase production, aucun merge et aucun déploiement production.
- Les tests CI et la recette manuelle sur Preview restent requis avant validation utilisateur.


## Classements par période et comparaison

- RPC `get_goal_leaderboard_period` et `get_organization_goal_leaderboard_period` : calcul côté base, période d’affectation bornée, contrôle `goals.manage`, accès aux établissements et permissions de domaine pour chaque membre.
- Les RPC historiques tout-temps ont été corrigées pour utiliser la table d’instantanés d’équipe sans alias SQL invalide.
- Les RPC de classement sont `SECURITY DEFINER`, `search_path` vide et non exécutables par `anon`.
- Les filtres de période proposés dans l’interface sont 7, 30, 90 jours et depuis le début ; la comparaison porte sur la fenêtre précédente de même durée.
- Les performances individuelles disposent maintenant d’un historique quotidien en instantanés : objectifs attribués, objectifs atteints et taux de réussite à chaque relevé. Les relevés du jour sont actualisés toutes les heures, sans créer plusieurs points pour la même journée.
- Les instantanés sont conservés même si une affectation est ensuite retirée ou si l’objectif est supprimé. L’historique commence à la date d’activation du mécanisme et ne reconstitue pas artificiellement les jours antérieurs.
- Un graphique chronologique et une liste des 14 derniers relevés sont disponibles dans le module Objectifs. Les responsables peuvent sélectionner un collaborateur actif ; un employé ne consulte que sa propre évolution.
- Les données de chaque instantané sont filtrées au moment de la capture selon les accès à l’établissement et les permissions ventes, finance et stock. La table des instantanés n’est jamais lisible directement par les rôles clients ; une RPC agrégée contrôlée fournit uniquement les indicateurs autorisés.


## Historique quotidien des performances

- Table `goal_performance_snapshots` : une ligne par objectif, membre, établissement et date locale de l’entreprise. Les mises à jour horaires remplacent le point du même jour ; elles ne créent pas de doublons.
- Fonction privée `private.capture_goal_performance_snapshots()` : enregistre la valeur canonique `goals.current_value`, déjà actualisée par le traitement horaire des objectifs automatiques ; les destinataires proviennent des affectations individuelles et des instantanés d’équipes. Cette séparation évite de relire une deuxième fois les ventes, dépenses et stocks à chaque capture.
- Planification `15 * * * *` (UTC) : actualisation horaire des relevés quotidiens. Le premier relevé a été tenté lors de l’installation ; les nouveaux relevés apparaissent dès qu’un objectif est attribué et que le traitement planifié passe.
- RPC publique `get_goal_performance_history` en `SECURITY INVOKER` : exige l’authentification, le droit de lecture des objectifs, l’accès au site et, pour consulter un autre membre, `goals.manage`. L’agrégation privilégiée est déplacée dans une fonction du schéma privé, non exposé par l’API ; les permissions de domaine du membre sont revérifiées.
- Les relevés ne contiennent pas de détail transactionnel ; la RPC renvoie seulement des totaux quotidiens. Un objectif de plafond de dépenses est considéré atteint dans l’historique après son échéance si le plafond n’a pas été dépassé. La table est sous RLS, sans privilèges directs pour `anon` ou `authenticated`.
- La référence d’objectif n’a volontairement pas de clé étrangère avec suppression en cascade : les points historiques restent conservés après suppression de l’objectif.
- Vérification staging : création d’un objectif, affectation, capture d’un point et lecture via la RPC effectuées dans une transaction annulée. Le test confirme également l’absence de lecture directe de la table.


## Comparaisons des équipes et établissements

- RPC `get_goal_team_performance_period` : classement des équipes d’un établissement, avec membres éligibles, objectifs collectifs attribués et atteints, et taux de réussite.
- RPC `get_goal_location_comparison_period` : comparaison des établissements actifs auxquels le responsable a accès, avec objectifs attribués/atteints, taux de réussite et nombre d’équipes impliquées.
- Les périodes sont filtrées selon la date d’affectation des objectifs ; le statut affiché est le statut actuel de l’objectif au moment de la consultation. La période précédente est affichée en comparaison lorsque la fenêtre choisie est de 7, 30 ou 90 jours.
- Les objectifs individuels et collectifs sont dédupliqués par objectif pour les statistiques d’établissement. Les statistiques d’équipe sont calculées par équipe, sans multiplier un objectif par le nombre de membres.
- Les fonctions publiques sont des wrappers `SECURITY INVOKER`. Les agrégations privilégiées résident dans le schéma privé, avec authentification, permission `goals.manage`, contrôle d’accès à l’établissement et vérification des permissions de domaine de chaque membre.
- Aucun montant, chiffre d’affaires, détail de dépense ou quantité de stock n’est renvoyé : les rapports exposent uniquement des volumes d’objectifs et des taux d’atteinte. Les objectifs financiers, ventes et stock sont exclus lorsque les permissions correspondantes ne sont pas présentes.
- Vérification staging : les deux RPC ont été appelées avec une identité de responsable dans une transaction annulée ; les établissements accessibles sont retournés et aucun établissement inaccessible n’est inclus. La suite SQL de sécurité confirme les droits d’exécution, le mode invoker des wrappers et la sécurité des fonctions privées.

## Alertes de vigilance et rythme des objectifs collectifs

- La page Objectifs calcule à chaque consultation les alertes associées aux objectifs attribués aux équipes de l'établissement actif.
- Un objectif actif dont l'échéance est passée est signalé « En retard ».
- Pour un objectif actif avant échéance, le rythme attendu est calculé selon le temps écoulé entre les dates de début et de fin. Une alerte « À surveiller » apparaît lorsque la progression est inférieure d'au moins 15 points au rythme attendu. Pour un plafond de dépenses, la logique est inversée : une consommation budgétaire supérieure d'au moins 15 points au rythme attendu déclenche l'alerte.
- Les alertes indiquent l'équipe, l'objectif, la progression, le rythme attendu et l'échéance. Elles sont limitées aux équipes et objectifs visibles dans l'établissement courant.
- Les alertes sont recalculées côté serveur à chaque consultation et ne créent pas de notification persistante ni de tâche planifiée. Elles ne remplacent donc pas les notifications d'échéance automatisées déjà présentes.
- Les objectifs futurs, terminés ou annulés ne génèrent pas d'alerte de risque.


## Notifications persistantes de vigilance des équipes

- Le traitement privé `private.process_goal_team_risk_notifications()` vérifie chaque heure les objectifs collectifs actifs.
- Une alerte est créée pour chaque membre capturé au moment de l'affectation collective lorsque l'objectif est en retard ou que son rythme est à risque (écart d'au moins 15 points). Pour les plafonds de dépenses, le sens du calcul est inversé : une consommation trop rapide déclenche l'alerte.
- Les destinataires doivent toujours être membres actifs, disposer de `goals.read`, accéder à l'établissement et conserver les permissions du domaine de l'objectif. Les alertes ne révèlent aucun montant ni détail opérationnel.
- Le type `goal_team_risk` est dédupliqué par objectif et destinataire grâce à l'index unique déjà présent. Une même alerte ne se répète donc pas à chaque passage horaire.
- Le traitement est planifié à la minute 15 de chaque heure UTC et les alertes apparaissent dans le centre de notifications existant avec les autres notifications d'objectifs.
- La fonction est privée, `SECURITY DEFINER`, avec `search_path` vide ; son exécution est réservée à `service_role`.
- Migration `20261215550000_persist_team_goal_risk_notifications.sql` appliquée à DailyFlow-Staging uniquement ; production inchangée.
- Vérification staging : contrainte de type, fonction privée `SECURITY DEFINER` avec `search_path` vide, droits `service_role` uniquement, planification horaire et index de déduplication confirmés ; suite SQL de sécurité complète réussie.
- Au moment de la vérification, staging ne contenait aucune affectation collective ni destinataire capturé (0/0) : aucun envoi réel ne pouvait donc être observé. Le premier rappel apparaîtra après qu'un objectif soit affecté à une équipe et qu'un passage horaire détecte un risque.


## Récompenses et motivation des collaborateurs

- À la première transition d'un objectif attribué vers le statut « completed », chaque membre actif éligible reçoit 10 points de reconnaissance. Les affectations individuelles et les membres capturés au moment de l'affectation d'équipe sont regroupés sans doublon.
- Les points sont non monétaires : ils ne constituent ni une prime, ni un paiement, ni un solde convertible. Le système sert à reconnaître les accomplissements.
- Les niveaux affichés sont calculés à partir du total des points : Débutant, Motivé (50), Engagé (100), Performant (250), Expert (500), Champion (1000).
- La page Objectifs affiche le total personnel, le niveau atteint, la distance jusqu'au prochain palier et les cinq dernières récompenses.
- Une notification personnelle « Récompense » est créée lors de l'attribution des points.
- Table `goal_reward_events` protégée par RLS : chaque collaborateur ne lit que ses propres récompenses dans les établissements auxquels il a accès. Les écritures directes sont interdites.
- Fonction de trigger privée `private.award_goal_completion_rewards()`, `SECURITY DEFINER`, `search_path` vide ; elle revérifie le statut de membre, l'accès à l'établissement et les permissions du domaine. Une contrainte unique empêche de réattribuer les points pour le même objectif.
- Migration `20261215560000_goal_completion_rewards.sql` appliquée à DailyFlow-Staging uniquement. Production inchangée.


## Palmarès des récompenses individuelles et collectives

- La carte « Palmarès des récompenses » présente deux classements sur la période sélectionnée : les collaborateurs ayant obtenu le plus de points et les équipes ayant obtenu le plus de récompenses collectives.
- Une récompense individuelle vaut 10 points pour le membre éligible lors de l'atteinte d'un objectif qui lui a été attribué.
- Une récompense collective vaut 10 points pour l'équipe lorsqu'un objectif attribué à cette équipe est atteint. Elle est comptée une fois par affectation d'équipe, indépendamment du nombre de membres.
- Les classements sont consolidés sur les établissements auxquels le gestionnaire connecté a accès. Les RPC vérifient `goals.manage`, la portée de l'organisation, les accès aux établissements et une période valide. Ils ne donnent pas accès aux données opérationnelles ni aux montants financiers.
- Le classement nominatif est réservé aux gestionnaires autorisés ; les collaborateurs continuent à voir leur propre total et leur historique de récompenses dans leur espace personnel.
- Table `goal_team_reward_events` : RLS activée, aucun accès direct client, unicité par affectation collective. Les récompenses sont créées par le trigger privé lors de la transition d'un objectif vers « completed ».
- RPC `get_goal_reward_leaderboard` et `get_goal_team_reward_leaderboard` : `SECURITY DEFINER`, `search_path` vide, exécution réservée aux utilisateurs authentifiés ayant `goals.manage`.
- Migration `20261215570000_goal_reward_leaderboards.sql` appliquée à DailyFlow-Staging uniquement. Production inchangée.

- Migration complémentaire `20261215580000_explicit_deny_goal_team_reward_events.sql` ajoute une politique RLS de refus explicite sur la table des récompenses collectives, en défense en profondeur. La lecture des classements passe exclusivement par les RPC protégées.

- Migration `20261215590000_preserve_team_reward_history.sql` retire les clés étrangères vers les lignes d'équipe et d'affectation pour que les points déjà gagnés restent dans l'historique si une équipe est archivée ou une affectation retirée. Les identifiants et le nom sont conservés comme instantané.

- Migration `20261215600000_harden_goal_reward_leaderboard_rpcs.sql` place les implémentations sensibles dans le schéma privé et expose uniquement des wrappers `SECURITY INVOKER` avec `search_path` vide. Les helpers privés conservent les contrôles d'identité, de permission et d'accès aux établissements.
