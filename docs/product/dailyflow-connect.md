# DailyFlow Connect — communication interne

## Objectif
Un espace de communication intégré à DailyFlow pour partager les informations de travail entre le propriétaire, les responsables autorisés et les employés. Il ne donne jamais accès aux données privées ou financières de l'entreprise.

## Fonctions prévues
- Annonces officielles ciblées sur l'entreprise ou un établissement, avec accusé de lecture.
- Conversations de groupe par établissement/équipe et, après durcissement, conversations individuelles.
- Sondages à choix unique, avec date de clôture et résultats agrégés.
- Notifications internes pour nouveaux messages, annonces et sondages.
- Signalement des messages par les membres et file de modération réservée aux responsables autorisés.
- Conversations individuelles employeur-employé prévues dans une étape suivante, avec consentement/autorisation et contrôle strict des membres.

## Règles de sécurité
- Chaque espace possède un organization_id; les espaces par établissement ont aussi un location_id.
- Les membres actifs ne lisent que les espaces auxquels ils ont été ajoutés.
- La création d'un espace est réservée aux membres disposant de members.manage; les membres ciblés doivent appartenir à la même entreprise et, pour un espace de site, être affectés à ce site.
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

## Version de départ
Le premier périmètre est volontairement simple : annonces et groupes, messages texte, sondages non anonymes à choix unique et notifications dans l'application. Pas de pièces jointes, appels audio/vidéo, partage de fichiers, messagerie externe ou sondages anonymes au lancement.

## Critères de validation avant activation
- Tests négatifs multi-entreprises et multi-établissements.
- Vérifier l'impossibilité d'accéder à un espace sans y être membre, y compris par API.
- Vérifier qu'un employé ne peut pas s'ajouter à un espace ou modifier ses membres.
- Vérifier qu'un membre ne peut pas lire les votes individuels des autres.
- Vérifier qu'un signalement ne peut être créé que par un membre de l'espace, qu'un membre ne peut pas signaler ses propres messages et que seul un responsable autorisé peut traiter un signalement.
- Tester les fermetures de sondage, les résultats différés et les notifications.
- Tester les messages trop longs, contenus vides, membres désactivés et espaces archivés.

## État exact au 14 décembre 2026
- La navigation /connect et la documentation produit existaient déjà.
- Les migrations de base, notifications et modération sont présentes sur la branche integration/phase-1-foundations.
- La page /connect est reliée aux espaces, messages, sondages et notifications. Les formulaires de signalement et la file de modération sont également ajoutés sur la branche.
- Les migrations ne sont pas appliquées au projet Supabase actif. Aucun test SQL/RLS sur environnement isolé n'a été exécuté. Le système de conversations individuelles n'est pas encore implémenté.
- Aucune mise en production ni fusion de PR n'a été faite.
