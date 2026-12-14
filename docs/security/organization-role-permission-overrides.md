# Gestion des permissions par entreprise

## Décision d'architecture

La table historique `role_permissions` est partagée entre les entreprises. La modifier directement depuis l'interface d'une entreprise modifierait donc les droits de toutes les entreprises qui utilisent le même rôle système. L'éditeur ne doit jamais écrire dans cette table.

La personnalisation utilise deux tables isolées par organisation :

- `organization_role_permission_configs` : indique qu'un rôle est personnalisé pour une entreprise. L'absence de ligne signifie que le profil standard reste appliqué.
- `organization_role_permissions` : liste explicite des droits accordés au rôle personnalisé dans cette entreprise.

Une configuration personnalisée remplace le profil standard pour ce rôle dans cette seule entreprise. Les droits non cochés sont donc retirés. Le rôle propriétaire est exclu de l'éditeur et reste protégé.

## Sécurité

- Seul le propriétaire de l'organisation peut enregistrer une personnalisation.
- La Server Action vérifie le rôle et appelle une RPC transactionnelle.
- La RPC répète la vérification du propriétaire, refuse le rôle `owner`, valide les identifiants et remplace la liste de droits de manière atomique.
- La fonction `private.has_permission` consulte d'abord les droits personnalisés de l'organisation, sinon retombe sur `role_permissions`.
- La lecture des overrides est limitée au propriétaire et aux membres actifs du rôle concerné.
- Les menus et gardes serveur utilisent également la liste effective via `getUserPermissionCodes`.

## État sur la branche de développement

- Migration ajoutée : `20261214100000_organization_role_permission_overrides.sql`.
- Éditeur par rôle ajouté à `/permissions`.
- Action serveur propriétaire uniquement ajoutée.
- Les profils non personnalisés conservent les droits par défaut.
- Le propriétaire ne peut pas retirer ses propres droits.

## Limites de validation

Cette migration et ces changements de code sont uniquement sur `integration/phase-1-foundations`. Ils n'ont pas été appliqués au projet Supabase actif. Les tests d'intégration RLS/RPC, les tests de changement de rôle et la vérification CI restent à faire dans une base isolée. Ne pas activer ou fusionner cette fonctionnalité avant ces vérifications.

## Suite

Après obtention d'une base de staging :
1. appliquer la migration sur staging ;
2. tester propriétaire, admin, manager, employé et lecteur avec des comptes distincts ;
3. vérifier navigation, accès URL direct, Server Actions et RPC ;
4. vérifier qu'une personnalisation d'une entreprise ne modifie jamais les autres ;
5. ajouter un journal d'audit des changements de permissions ;
6. seulement ensuite préparer l'activation contrôlée.
