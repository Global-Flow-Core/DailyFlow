# DailyFlow Connect — communication interne

## Objectif
Un espace de communication intégré à DailyFlow pour partager les informations de travail entre le propriétaire, les responsables autorisés et les employés. Il ne donne jamais accès aux données privées ou financières de l'entreprise.

## Fonctions prévues
- Annonces officielles ciblées sur l'entreprise ou un établissement, avec accusé de lecture.
- Conversations de groupe par établissement/équipe et conversations privées individuelles entre deux membres actifs.
- Sondages à choix unique, avec date de clôture et résultats agrégés.
- Notifications internes pour nouveaux messages, annonces et sondages.
- Centre de notifications avec filtres « toutes » / « non lues », historique des 100 dernières alertes, priorité visuelle des annonces officielles et actions de lecture individuelle ou globale.
- Les nouveaux événements de notification sont diffusés en temps réel via Supabase Realtime ; l'historique et le compteur non lu se rafraîchissent sans rechargement manuel.
- L'abonnement Realtime est monté uniquement pour les utilisateurs ayant les permissions `notifications.read` et `connect.read`, filtré par destinataire et contrôlé par les policies SELECT RLS.
- Migration `20261214150000_dailyflow_connect_realtime_notifications.sql` : ajout de `communication_notifications` à la publication `supabase_realtime` (idempotent).
- Cette diffusion est limitée à l'application ouverte : elle ne constitue pas une notification push mobile, navigateur ou e-mail.
- Compteur de notifications non lues dans la barre supérieure, visible uniquement aux rôles autorisés.
- Signalement des messages par les membres et file de modération réservée aux responsables autorisés.
- Conversations individuelles employeur-employé entre deux membres actifs, avec contrôle strict des participants.

## Règles de sécurité
- Chaque espace possède un organization_id; les espaces par établissement ont aussi un location_id.
- Les membres actifs ne lisent que les espaces auxquels ils ont été ajoutés.
- La création d'un espace est réservée aux membres disposant de members.manage; les membres ciblés doivent appartenir à la même entreprise et, pour un espace de site, être affectés à ce site.
- Une conversation privée contient exactement deux participants actifs; aucun responsable ou administrateur n'est ajouté automatiquement.
- Un membre ne peut ouvrir une conversation qu'avec un autre membre actif de la même entreprise; la liste des destinataires ne révèle ni adresse e-mail ni téléphone.
- Les conversations privées n'acceptent pas de sondages et ne peuvent pas être transformées en groupes.
- Les membres suspendus ou retirés de l'entreprise perdent l'accès aux espaces et notifications Connect.
- Les employés ne peuvent pas s'ajouter eux-mêmes, changer les permissions, publier comme propriétaire ou accéder aux conversations de direction.
- Les messages ne sont accessibles qu'aux membres de l'espace.
- Les votes individuels sont privés : les résultats passent par une RPC agrégée qui respecte le paramètre de visibilité.
- Aucun contenu Connect n'est envoyé à DailyFlow AI par défaut.
- Les sondages anonymes ne sont pas proposés dans cette première version : l'anonymat n'est pas encore garanti.

## Modèle SQL préparé
Migrations :
- 20261213170000_dailyflow_connect.sql : espaces, membres, messages, accusés de lecture, sondages, options et votes ; politiques RLS et RPC de création d'espace.
- 20261213171000_dailyflow_connect_rls_recursion_fix.sql : fonction de vérification d'appartenance pour éviter les récursions de policies RLS.
- 20261213172000_dailyflow_connect_notifications_polls.sql : notifications internes, création de sondage et lecture agrégée des résultats ; les votes individuels ne sont lisibles que par leur auteur.
- 20261213173000_dailyflow_connect_notification_grants.sql : limite la mise à jour des notifications au seul marqueur read_at.
- 20261214120000_dailyflow_connect_message_moderation.sql : signalements de messages, conservation du texte signalé pour examen et RPC de modération (examiner, classer sans suite ou retirer le message).
- 20261214130000_dailyflow_connect_direct_messages.sql : conversations individuelles à deux participants, liste minimale des destinataires, notifications et retrait d'accès aux membres inactifs.
- Le centre de notifications réutilise la table communication_notifications ; aucune deuxième table de notifications n'est créée. Les priorités sont calculées à partir du type d'événement dans l'interface.

## Version de départ
Le premier périmètre est volontairement simple : annonces et groupes, messages texte, sondages non anonymes à choix unique et notifications dans l'application. Pas de pièces jointes, appels audio/vidéo, partage de fichiers, messagerie externe ou sondages anonymes au lancement.

## Critères de validation avant activation
- Tests négatifs multi-entreprises et multi-établissements.
- Vérifier l'impossibilité d'accéder à un espace sans y être membre, y compris par API.
- Vérifier qu'un employé ne peut pas s'ajouter à un espace ou modifier ses membres.
- Vérifier qu'un membre ne peut pas lire les votes individuels des autres.
- Vérifier qu'un signalement ne peut être créé que par un membre de l'espace, qu'un membre ne peut pas signaler ses propres messages et que seul un responsable autorisé peut traiter un signalement.
- Vérifier qu'une conversation privée contient exactement deux membres, qu'un tiers ne peut pas lire ses messages et qu'aucun responsable n'est ajouté automatiquement.
- Vérifier qu'un membre suspendu perd l'accès aux conversations et notifications, et qu'une conversation privée ne permet pas de créer un sondage.
- Tester les fermetures de sondage, les résultats différés et les notifications.
- Tester les messages trop longs, contenus vides, membres désactivés et espaces archivés.

## État exact au 14 décembre 2026
- La navigation /connect et la documentation produit existaient déjà.
- Les migrations de base, notifications et modération sont présentes sur la branche integration/phase-1-foundations.
- La page /connect est reliée aux espaces, messages, sondages et notifications. Les formulaires de signalement, la file de modération et l'interface de conversations privées sont ajoutés sur la branche.
- Les conversations privées sont limitées à deux membres actifs de la même entreprise; aucun tiers n'est ajouté automatiquement. Les notifications ouvrent directement la conversation concernée.
- L'onglet Notifications présente les 100 dernières alertes Connect, les vues toutes/non lues, la priorité des annonces et les actions marquer comme lu/tout marquer comme lu. Un compteur non lu est affiché dans la barre supérieure selon les droits.
- Les migrations ne sont pas appliquées au projet Supabase actif. Aucun test SQL/RLS sur environnement isolé n'a été exécuté; l'activation réelle reste donc bloquée jusqu'à validation en staging.
- Les notifications sont consultées au chargement de la page ; aucune livraison push, e-mail, ni actualisation temps réel n'est promise dans cette étape.
- Aucune mise en production ni fusion de PR n'a été faite.
