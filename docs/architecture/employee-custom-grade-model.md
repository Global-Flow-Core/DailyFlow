# DailyFlow — Modèle de grades personnalisés par entreprise

## État constaté

Le catalogue `public.roles` est global et contient actuellement les rôles système (owner, admin, manager, employee, viewer). Les membres et invitations référencent directement `roles.id`. Les permissions de rôle sont personnalisables par entreprise dans `organization_role_permissions`, mais le nom, le code et l'existence du rôle restent globaux.

Conséquence : l'employeur peut personnaliser les droits des grades standards, mais ne peut pas encore créer un grade propre à son entreprise (par exemple « Chef de caisse », « Responsable de stock » ou « Superviseur régional »).

## Objectif fonctionnel

Permettre à chaque entreprise de créer, modifier, désactiver et attribuer ses propres grades, avec un ensemble de permissions et un périmètre d'établissements. Un grade d'une entreprise ne doit jamais apparaître ni être attribuable dans une autre entreprise.

## Architecture recommandée

Ne pas ajouter les grades personnalisés directement dans `public.roles`: cette table est globale et référencée par les membres, invitations et permissions. Modifier sa sémantique risquerait de changer les accès d'autres entreprises.

Créer plutôt un modèle organisationnel dédié :

- `organization_custom_roles`: identifiant, organisation, nom, code interne, description, statut actif/archivé, auteur et dates.
- `organization_custom_role_permissions`: permissions accordées au grade, avec clé étrangère vers le grade personnalisé et le catalogue `public.permissions`.
- Ajouter un type de grade explicite sur `organization_members` et `invitations` (rôle système ou grade personnalisé), avec contrainte garantissant qu'un seul des deux identifiants est renseigné.
- Garder les rôles système existants pour owner/admin/manager/employee/viewer et préserver leur compatibilité.
- Introduire une fonction centrale de résolution des permissions qui combine rôle système, grade personnalisé et overrides individuels, dans cet ordre documenté : droits du grade, puis refus individuel, puis autorisations individuelles, tout en conservant les protections absolues du propriétaire.
- Les grades personnalisés ne peuvent jamais accorder les droits de propriétaire, modifier les permissions fondamentales de sécurité, gérer les abonnements ou administrer les rôles, sauf autorisation explicitement réservée au propriétaire.
- Une désactivation empêche les nouvelles affectations et invitations; les membres existants doivent être réaffectés ou le grade réactivé. Ne pas supprimer un grade utilisé.
- Tout changement de grade ou de permissions doit produire un événement d'audit avec l'acteur, l'entreprise, l'ancien et le nouveau grade, les permissions modifiées et l'heure.

## Règles de sécurité obligatoires

1. Toutes les lectures et mutations sont limitées à l'organisation active et aux membres autorisés.
2. Seul le propriétaire crée, modifie, archive ou supprime les grades personnalisés et leurs permissions.
3. Un administrateur ne peut pas créer un grade avec des privilèges d'administration, modifier un grade système, ni promouvoir un membre vers un grade supérieur.
4. Les fonctions SQL vérifient elles-mêmes l'identité, l'organisation, l'état du membre et les droits; les contrôles de l'interface ne suffisent pas.
5. Les grades personnalisés n'accordent aucun accès implicite aux données financières, personnelles, RH ou multi-établissements.
6. Les affectations d'établissements restent indépendantes du grade et sont toujours appliquées par RLS.
7. Une personne ne peut pas modifier son propre grade ni ses propres permissions.

## Plan de livraison

- Étape A : migration additive et contraintes, sans toucher aux rôles existants.
- Étape B : resolver de permissions compatible avec les rôles standards et personnalisés.
- Étape C : RPC sécurisées de création, modification, archivage et attribution.
- Étape D : interface « Grades de l'entreprise » et sélection du grade dans les invitations.
- Étape E : tests SQL multi-entreprises, tests de permissions, tests d'invitations et tests de régression des rôles système.
- Étape F : migration de staging et validation complète avant toute évolution de production.

## Critères d'acceptation

- Une entreprise A ne peut ni lire ni attribuer les grades de l'entreprise B.
- Les rôles système existants continuent de fonctionner sans changement de droits.
- Les permissions financières restent désactivées par défaut pour les employés.
- Un refus individuel ne peut pas être contourné par un grade.
- Les grades utilisés ne peuvent pas être supprimés accidentellement.
- Les changements sont traçables et les routes/actions/RLS utilisent la même résolution de permission.
