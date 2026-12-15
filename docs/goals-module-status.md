# DailyFlow — Module Objectifs

Date : 15 décembre 2026  
Branche de développement : `integration/phase-3-finance-admin`

## Première version livrée en développement

- Module « Objectifs » ajouté au groupe Pilotage de la navigation.
- Objectifs rattachés à l'entreprise et à l'établissement actif.
- Deux modes de suivi :
  - Manuel : un responsable autorisé met à jour la progression.
  - Automatique : compteur de ventes validées sur la période de l'objectif.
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
- Les montants de ventes ne sont pas exposés par ce module : le compteur automatique ne lit que le nombre de ventes validées.

## À développer ensuite

- Affecter un objectif à un employé ou à une équipe.
- Décliner un objectif d'entreprise en objectifs par établissement et par membre.
- Ajouter des objectifs automatiques de stock et de finance avec vérification des permissions correspondantes.
- Historique des changements de cible et de progression.
- Alertes avant échéance, retards et objectifs atteints, intégrées aux notifications DailyFlow.
- Vue consolidée multi-établissements selon les droits et le forfait.

## Environnement et validation

- Migration `20261215250000_company_goals_foundation.sql` appliquée à DailyFlow-Staging uniquement.
- Vérifications SQL effectuées : RLS activé, lecture authentifiée autorisée, écritures directes refusées, RPC réservées aux utilisateurs authentifiés, fonctions SECURITY DEFINER avec `search_path` vide.
- Aucune modification de Supabase production, aucun merge et aucun déploiement production.
- Les tests CI et la recette manuelle sur Preview restent requis avant validation utilisateur.
