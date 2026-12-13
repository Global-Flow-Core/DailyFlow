# DailyFlow Connect — communication interne

## Objectif

Créer un espace de communication intégré à DailyFlow pour permettre à l'employeur, aux responsables autorisés et aux employés de partager les informations utiles au fonctionnement de l'entreprise, sans dépendre d'une messagerie externe.

## Fonctions prévues

### 1. Annonces officielles
- L'employeur ou les personnes explicitement autorisées publient une annonce.
- Ciblage : toute l'entreprise, un ou plusieurs établissements, ou un groupe de rôles.
- Date de publication et, si utile, date d'expiration.
- Accusé de lecture pour les annonces importantes.
- Seuls les auteurs et modérateurs autorisés peuvent modifier/retirer une annonce ; conserver un journal des modifications.

### 2. Conversations
- Messages individuels employeur/responsable ↔ employé.
- Conversations de groupe par établissement ou équipe.
- Les employés ne peuvent ajouter des participants que si l'employeur l'autorise.
- Les conversations sont limitées aux membres actifs et aux établissements auxquels ils sont affectés.
- Possibilité de signaler un message et de bloquer les pièces jointes dans la première version.
- Les messages supprimés/édités doivent laisser une trace d'audit ; prévoir une politique de conservation claire.

### 3. Sondages
- Questions à choix unique ou multiple, réponses facultatives ou obligatoires, date de clôture.
- Ciblage par entreprise, établissement ou équipe.
- Résultats en direct ou après clôture, selon le choix de l'auteur.
- Mode anonyme possible : si activé, aucun écran ni export ne doit permettre à l'employeur ou à un administrateur de relier une réponse à un employé. Ne pas promettre l'anonymat tant que le modèle de données et les tests ne le garantissent pas.
- Un vote par membre et par sondage ; modification du vote autorisée seulement si l'auteur l'a permis.

### 4. Notifications et organisation
- Notification dans l'application pour nouveau message, annonce, mention et sondage.
- Préférences de notification par utilisateur, sans désactiver les alertes critiques de sécurité.
- État lu/non lu et filtre par établissement.
- Plus tard : calendrier d'équipe, demandes de disponibilité, réunions et accusés de réception de consignes.

## Permissions et confidentialité

- Le propriétaire contrôle la création des espaces, les règles de communication et les personnes pouvant publier des annonces officielles.
- Les responsables ne modèrent que les espaces qui leur sont délégués.
- Les employés lisent et écrivent uniquement dans les conversations, annonces et sondages ciblés vers eux.
- Un employé ne peut pas consulter les conversations privées d'autres personnes, les échanges de direction, les données personnelles privées du propriétaire, les finances, les abonnements ou les informations bancaires.
- Les données de communication sont isolées par organization_id et, si nécessaire, location_id.
- Toutes les lectures et écritures doivent être protégées par RLS et RPC/Server Actions. Ne jamais compter uniquement sur le masquage d'un bouton.
- Aucun contenu de discussion ne doit être envoyé à l'assistant IA ou utilisé pour entraîner des modèles sans autorisation explicite et transparente.
- Prévoir signalement, modération, blocage et journal d'audit des actions administratives.

## Version de départ recommandée

1. Annonces officielles et accusés de lecture.
2. Conversations de groupe simples par établissement.
3. Sondages non anonymes au départ, avec règles de confidentialité explicites.
4. Notifications internes.

Les messages privés individuels, sondages anonymes garantis, pièces jointes et outils avancés seront ajoutés après mise en place et tests de la sécurité, de la conservation et de la modération.

## Modèle de données à concevoir avant toute migration

- communication_spaces : organisation, type (annonce/groupe/direct), établissement facultatif, titre, créateur, statut.
- communication_members : espace, membre, rôle dans l'espace, date d'entrée/sortie.
- communication_messages : espace, auteur, contenu, date, statut, lien éventuel vers un message.
- communication_message_receipts : message, membre, date de lecture.
- communication_polls : espace, auteur, question, paramètres, clôture, statut.
- communication_poll_options : sondage, libellé, ordre.
- communication_poll_votes : sondage, option, membre ou jeton anonyme selon modèle retenu ; jamais de mélange qui compromettrait l'anonymat annoncé.
- communication_reports : signalements de messages, motif, statut, modérateur.

Toutes les tables doivent porter une clé d'organisation ou pouvoir la vérifier sans ambiguïté ; contraintes composites pour empêcher les participants ou messages inter-entreprises.

## Critères de validation avant lancement

- Un membre d'une entreprise ne lit jamais les données d'une autre entreprise.
- Un employé ne voit que les espaces où il est membre ou explicitement ciblé.
- Un employé d'un établissement ne voit pas les espaces d'un autre établissement sans affectation.
- Un employé ne peut pas se faire passer pour l'employeur, publier une annonce officielle ou modifier les permissions.
- Un participant retiré perd immédiatement l'accès aux nouveaux contenus et selon la politique définie aux anciens contenus.
- Un sondage anonyme ne permet pas de relier une réponse à un compte, y compris via les logs, exports et accès administratifs ordinaires.
- Tests négatifs sur URL directe, API, RLS, RPC, exports et notifications.

## État

Spécification produit et entrée de navigation préparées sur la branche de développement. La messagerie réelle, les sondages, le modèle de données, les politiques RLS et les notifications ne sont pas encore implémentés. Aucune migration Supabase ni mise en production n'est effectuée.
