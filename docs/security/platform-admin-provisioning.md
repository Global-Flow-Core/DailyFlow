# Provisionnement des administrateurs plateforme

## Principe

Les administrateurs Global Flow Core IX sont distincts des propriétaires, administrateurs et employés des organisations clientes DailyFlow. Aucun rôle d'entreprise ne confère automatiquement un accès à `/admin`.

La table `public.platform_admins` ne peut pas être modifiée par les utilisateurs authentifiés. Les attributions et révocations sont des opérations opérateur réservées à un administrateur de base de données de confiance.

## Niveaux

- `super_admin` : administration plateforme complète (à développer progressivement).
- `billing_admin` : consultation et création de campagnes de promotion d'abonnements.
- `support_admin` : accès plateforme de support, sans droit de création de campagnes de facturation.

## Procédure contrôlée pour le premier administrateur

1. Créer ou vérifier le compte de la personne dans Supabase Auth par le parcours normal d'inscription/confirmation.
2. Vérifier son identité hors bande et obtenir son UUID Auth depuis la console Supabase.
3. Vérifier une seconde fois l'UUID et le niveau d'accès demandé.
4. Depuis le SQL Editor Supabase avec un compte propriétaire de projet, exécuter une insertion explicite dans `public.platform_admins` en utilisant l'UUID vérifié et le niveau convenu.
5. Contrôler la ligne créée, puis demander à la personne de se reconnecter et tester `/admin/promotions`.
6. Pour révoquer l'accès, désactiver la ligne (`is_active = false`) avec le même processus opérateur et conserver la trace de l'intervention.

Exemple de forme SQL à adapter uniquement après vérification de l'UUID et de l'opérateur :

```sql
insert into public.platform_admins (user_id, access_level, granted_by)
values ('UUID_AUTH_VERIFIE'::uuid, 'super_admin', 'UUID_OPERATEUR_VERIFIE'::uuid);
```

Ne jamais placer ces UUID dans le code client, les variables publiques, une URL ou un dépôt Git. Ne jamais créer une fonction publique permettant à un utilisateur de s'attribuer lui-même le rôle.

## État actuel

La migration de fondation et la console `/admin/promotions` sont présentes sur la branche `integration/phase-1-foundations`. Elles ne sont pas encore appliquées au projet Supabase actif. Aucun compte n'a été ajouté comme administrateur plateforme.

Les campagnes créées par cette première interface restent en brouillon. Elles ne sont pas appliquées au prix d'un abonnement et ne déclenchent aucun paiement.
