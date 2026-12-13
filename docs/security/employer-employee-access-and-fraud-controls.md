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
