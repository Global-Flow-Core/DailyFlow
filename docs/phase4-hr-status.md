# DailyFlow — Phase 4 RH & gestion des accès

## Périmètre présent sur `integration/phase-4-hr-access`

- Annuaire RH multi-établissements et archivage des départs (fondation antérieure).
- Rôles, permissions par entreprise, invitations et accès par établissement.
- Calendriers d'entreprise/personnels, rappels et notifications.
- DailyFlow Connect : annonces, conversations et sondages.
- Objectifs, affectations individuelles/équipes, progression et récompenses.
- Liaison d'une fiche employé à un compte membre DailyFlow.
- Espace RH personnel : pointage d'arrivée/départ, demandes de congés et consultation des évaluations.
- Console RH : liaison des comptes, traitement des congés, consultation des pointages et création d'évaluations.
- Contrats de travail : création, suivi des statuts et échéances, accès individuel employé.
- Carrière : onglet strictement personnel réservé aux employés pour leur parcours, leurs expériences, leurs évaluations et leur droit de réponse. Les employeurs n'ont pas cet onglet et ne peuvent pas ouvrir sa route, même par URL directe.
- Recrutement : les employeurs autorisés consultent dans cet espace les profils professionnels partagés volontairement avec leur entreprise ; les partages expirés ou révoqués sont filtrés par les règles RLS.
- Recrutement : offres de poste, candidatures, coordonnées candidates et suivi des étapes, limités aux responsables RH disposant des permissions requises.
- DailyFlow Talent reste une extension de l'écosystème DailyFlow ; ses fonctions Carrière et Recrutement sont désormais réactivées dans la branche d'intégration.

## Sécurité et données

- RLS activé sur les nouvelles tables RH.
- Les employés lisent uniquement leurs propres pointages, demandes et évaluations.
- Les responsables voient les informations RH selon leurs permissions et leurs établissements.
- La liaison d'un compte membre à une fiche employé exige désormais que le responsable puisse accéder à tous les établissements affectés à cette fiche.
- Une même identité membre ne peut pas être liée à plusieurs fiches employé dans la même entreprise.
- Les accès aux ventes séparent les métadonnées opérationnelles des montants, ces derniers étant fournis par une RPC soumise à `finances.read`.
- Le calendrier limite les événements personnels à leur créateur et réserve les événements d'entreprise/affectés aux permissions prévues.
- Les mutations passent par des RPC publiques SECURITY INVOKER qui appellent des helpers SECURITY DEFINER dans le schéma privé.
- Les écritures directes des rôles `anon` et `authenticated` sur les tables RH sont révoquées.
- Les migrations ont été appliquées et vérifiées uniquement sur Staging : `katjcbyrkredpfytafue`.
- La base de production n'a pas été modifiée.

## Tests de sécurité Staging

- `phase4_employee_directory_security.sql` — réussi.
- `phase4_goals_security.sql` — réussi.
- `phase4_hr_operations_security.sql` — réussi.
- `phase4_employee_self_service_security.sql` — réussi.
- `phase4_talent_features_restored.sql` — vérifie les permissions, RLS, privilèges des tables et RPC Carrière/Recrutement.
- `phase4_talent_employee_privacy.sql` — confirme qu'un employé ne peut consulter que son propre parcours ; les dossiers des collègues exigent career.manage.
- `phase4_employee_review_policy_consolidation.sql` — confirme la consolidation des règles de lecture des évaluations sans retirer le partage Carrière consenti.
- `phase4_hr_foreign_key_indexes.sql` — vérifie les cinq index ajoutés sur les clés étrangères RH.
- `phase4_career_share_permission.sql` — vérifie que le partage de profil exige l'autorisation personnelle `career.read`.
- Test Vitest des permissions personnelles : l'employé lié reçoit `career.read`, tandis que l'employeur ne conserve jamais cette permission même si elle est présente dans son rôle.
- `phase4_recruitment_contracts_security.sql` — vérifie les accès sécurisés au recrutement et le maintien des contrats de travail.
- `phase4_sales_finance_permission_boundaries.sql` — réussi sur Staging, y compris les contrôles de liaison de compte employé.

## Recette restante

- Vérifier le parcours employeur : lier un membre, consulter les pointages, approuver/refuser les congés et créer une évaluation.
- Vérifier le parcours employé sur iPhone et ordinateur : arrivée/départ, demande de congé et visibilité limitée à ses propres données.
- Vérifier les contrats de travail par établissement.
- Recetter Carrière avec un compte employé uniquement, puis vérifier que l'employeur n'a aucun onglet ni accès direct à `/career` et qu'il voit les profils partagés uniquement dans Recrutement.
- Vérifier que les accès directs et les établissements non attribués sont refusés.
- CI GitHub à revalider sur les derniers changements de l'audit.
- Un compte au rôle employé est présent sur Staging, mais il n'est pas encore lié à une fiche employé : ses permissions de carrière et l'interdiction de partage sans profil lié ont été vérifiées dans une transaction annulée. La recette complète du portail employé nécessite encore une fiche liée et un test utilisateur réel.
- La Phase 4 ne sera considérée comme terminée qu'après CI verte et recette manuelle utilisateur.
