# Plan de validation des permissions et de la confidentialité

## État et objectif

Ce document décrit les contrôles à exécuter sur une base Supabase isolée avant toute activation de la matrice de permissions de DailyFlow.

- Base de staging isolée : projet `DailyFlow-Staging` (`katjcbyrkredpfytafue`).
- La base de staging contient 60 migrations appliquées et 50 tables publiques avec RLS activé.
- Le Preview Vercel de `integration/phase-1-foundations` est READY sur le commit `c349885390744cfa43e2f315305493902f9a012a` ; compilation Next.js et vérification TypeScript terminées sans erreur.
- Les variables `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` sont définies pour le Preview de cette branche uniquement. Les cibles Production restent distinctes.
- La base de staging ne contient encore aucun utilisateur Auth (`auth.users = 0`) : aucun test avec de vrais JWT multi-rôles n'a donc été exécuté.
- Le projet Supabase actif `DailyFlow` (`mimwarcjyhqfliuuzawz`) n'a reçu aucune migration de cette série. Ne pas remplacer les tests isolés par une exécution sur la base active.

## Matrice attendue

| Profil | Accès attendu | Accès interdit par défaut |
| --- | --- | --- |
| Propriétaire | Tous les modules et toutes les données de son organisation | Données d'une autre organisation |
| Administrateur | Ventes, catalogue, stock, clients/fournisseurs, membres, permissions, Connect, avis et promotions de l'entreprise | Finances, abonnements, identité juridique réservée au propriétaire |
| Responsable | Ventes, lecture catalogue, gestion du stock, lecture clients/fournisseurs, établissements accessibles, Connect | Finances, RH, abonnements, administration des permissions |
| Employé | Ventes opérationnelles, lecture produits/catégories/stocks, établissements accessibles, Connect et notifications | Annuaire clients, finances, coûts d'achat, chiffre d'affaires, paiements, RH, paramètres, abonnements |
| Consultation | Lecture seule des informations opérationnelles autorisées | Toute création/modification, finances, clients privés, RH, abonnements |

Les droits effectifs peuvent être personnalisés par organisation ; les tests doivent vérifier à la fois les rôles par défaut et les exceptions explicites.

## Scénarios de validation négative

### Navigation et pages serveur

- Un employé ne voit pas les modules non autorisés dans la navigation desktop ou mobile.
- L'accès direct à une URL interdite retourne une page introuvable/accès refusé avant toute lecture métier.
- Le changement d'établissement ne permet jamais de choisir un site d'une autre organisation ou non affecté.
- Un employé ne peut pas ouvrir les paramètres, les abonnements, les rapports financiers, les dossiers RH ou l'administration des permissions.

### Accès direct à Supabase / PostgREST

Exécuter chaque test avec de vrais jetons Auth de comptes de test distincts, pas avec le service_role :

- Employé : lecture de `customers` et `suppliers` refusée ; lecture de `products`, `inventory_levels` et `inventory_movements` autorisée uniquement pour les établissements affectés.
- Employé : lecture de `expenses`, `other_revenues`, `budgets`, `invoices`, `invoice_items`, `invoice_payments` et `organization_subscriptions` refusée.
- Employé : lecture des lignes de vente détaillées et des paiements (`sale_items`, `sale_payments`) refusée.
- Manager : accès stock autorisé ; lecture financière, abonnements et RH refusée.
- Admin : opérations de gestion autorisées ; accès financier et abonnement refusé.
- Viewer : les mêmes lectures opérationnelles que prévues, mais toutes les écritures refusées.
- Tous les rôles : identifiants d'une autre organisation ou d'un autre établissement refusés, même si l'UUID est connu.

### RPC et fonctions SECURITY DEFINER

- `create_sale_draft` : autoriser seulement `sales.create`.
- `complete_sale` (six paramètres) : autoriser seulement `sales.update` et un établissement accessible.
- `record_manual_inventory_movement` : autoriser `stock.manage`, refuser un utilisateur sans ce droit.
- `record_sale_payment` : exiger à la fois `sales.update` et `finances.read`.
- `get_finance_report_summary` : refuser sans `finances.read` et `sales.read`.
- Pour chaque RPC, tester utilisateur non connecté, utilisateur suspendu, organisation étrangère, établissement non accessible et identifiant invalide.
- Vérifier les privilèges EXECUTE accordés à `anon`, `authenticated` et `service_role`, ainsi que `search_path` verrouillé.

## Blocage de confidentialité identifié : colonnes financières

Les politiques RLS filtrent les lignes, pas les colonnes. L'audit en lecture seule du projet actif montre que le rôle Postgres `authenticated` possède actuellement des droits SELECT sur des colonnes sensibles, notamment :

- `sales.total_minor`, `sales.paid_minor`, `sales.subtotal_minor`, `sales.discount_minor`, `sales.tax_minor` et `sales.currency` ;
- `sale_items.unit_price_minor`, `sale_items.line_total_minor`, `sale_items.discount_minor` et `sale_items.tax_minor` ;
- `sale_payments.amount_minor`, `sale_payments.currency` et les détails de paiement ;
- `products.cost_minor`.

La migration RLS de cette branche bloque les lignes complètes de `sale_items` et `sale_payments` aux utilisateurs sans `finances.read`, mais elle ne suffit pas à protéger les colonnes sensibles de `sales` et `products`.

**Avant activation réelle**, il faut choisir et implémenter une séparation de données au niveau base/API : par exemple retirer les accès directs aux tables sensibles et fournir des RPC ou projections opérationnelles qui ne retournent que les champs nécessaires, avec des RPC financières séparées et protégées par `finances.read`. Les pages et actions qui lisent ces champs doivent être adaptées, puis les accès directs PostgREST retestés avec des jetons d'employés.

Ne pas prétendre que le chiffre d'affaires ou le coût d'achat est totalement protégé tant que ce chantier n'est pas terminé.

## Vérifications de migration

1. Créer un environnement isolé et vérifier qu'il contient le schéma attendu.
2. Appliquer les migrations dans l'ordre, avec arrêt immédiat au premier échec.
3. Contrôler les rôles, permissions et policies créés ; rechercher les anciens codes `catalog.*`, `crm.*`, `inventory.*`, `finance.read`, `sales.manage` dans les policies et RPC actives.
4. Exécuter les tests automatiques du dépôt.
5. Exécuter les tests négatifs ci-dessus avec les comptes de test.
6. Exécuter les Security Advisors Supabase et examiner chaque avertissement SECURITY DEFINER.
7. Vérifier que les données de test d'une autre organisation restent invisibles.
8. Documenter les résultats et les écarts avant de proposer une activation.

## Règle de déploiement

Aucune migration de ce lot ne doit être appliquée au projet Supabase actif, et aucune PR ne doit être fusionnée en production, tant que l'environnement isolé, les tests multi-rôles et le chantier de confidentialité des colonnes ne sont pas validés.


## Résultats du premier contrôle staging — 14 décembre 2026

### Vérifié

- Les permissions attribuées par défaut à `employee` n'incluent pas `customers.read`, `finances.read`, `dashboard.read`, `employees.read` ni `subscription.read`.
- Le rôle `employee` dispose de `sales.read`, `sales.create`, `sales.update`, `products.read`, `categories.read`, `stock.read`, `locations.read`, `connect.read` et `notifications.read`.
- Les rôles `manager` et `viewer` n'ont pas `finances.read` dans la matrice observée.
- Les privilèges SQL directs du rôle Postgres `authenticated` comprennent toujours SELECT sur des colonnes sensibles de `sales`, `sale_items`, `sale_payments` et SELECT/INSERT/UPDATE sur `products.cost_minor`. La confidentialité financière des employés n'est donc PAS validée au niveau PostgREST.
- Les Security Advisors signalent 2 fonctions SECURITY DEFINER accessibles à `anon` : `get_public_feedback_form` et `submit_customer_feedback`. Ces endpoints publics sont intentionnels pour le formulaire d'avis, mais doivent faire l'objet d'un contrôle anti-abus/rate limiting et d'une revue de leurs validations.
- Les Advisors signalent aussi 37 fonctions SECURITY DEFINER accessibles à `authenticated`. Leur présence n'est pas une preuve d'exploitation : chaque fonction doit être revue pour vérifier l'identité, l'appartenance à l'organisation, les permissions, l'accès à l'établissement et un `search_path` fixe.

### Tests encore à faire

- Créer des comptes Auth de test isolés pour owner, admin, manager, employee et viewer, puis exécuter les scénarios avec leurs JWT réels.
- Vérifier navigation, accès direct aux pages, isolation inter-organisation et inter-établissement.
- Vérifier les refus directs PostgREST sur les colonnes financières après mise en place de la séparation de données.
- Vérifier les RPC avec et sans permissions et contrôler les journaux d'erreurs du Preview.

Aucun résultat de test Auth ou de confidentialité PostgREST ne doit être déclaré réussi avant ces tests réels.


## Contrôle complémentaire staging — 15 décembre 2026

Contrôle en lecture seule du projet isolé `DailyFlow-Staging` (`katjcbyrkredpfytafue`). Aucune requête de modification et aucune migration n'ont été exécutées pendant cet audit.

### État réel observé

- Le staging contient désormais 4 utilisateurs Auth et 1 organisation.
- Les adhésions actives observées couvrent seulement les rôles `owner` et `admin` ; aucun membre actif `manager`, `employee` ou `viewer` n'est disponible pour les scénarios multi-rôles.
- Les migrations de protection financière `20261214171000_financial_column_access_hardening` et `20261214172000_sales_rpc_financial_output_guard` sont présentes dans l'historique staging.
- Les quatre migrations du calendrier (calendriers, publication des rappels, livraison authentifiée, planification) sont également présentes.
- 53 tables du schéma public ont RLS activé.
- Vérification des privilèges SQL du rôle `authenticated` : aucun SELECT global sur `sales`, `products`, `sale_items` ou `sale_payments`. Les colonnes sensibles contrôlées (`sales.total_minor`, `sales.paid_minor`, `products.cost_minor`, `sale_items.unit_price_minor`, `sale_items.line_total_minor`, `sale_payments.amount_minor`) ne disposent pas de privilège SELECT direct.
- Ce résultat confirme la restriction des privilèges de colonnes au niveau SQL sur le staging ; il ne remplace pas les tests de requêtes PostgREST avec les JWT de chaque rôle.

### Security Advisors staging

- 3 constats INFO `rls_enabled_no_policy` : `private.document_counters`, `public.dailyflow_product_feedback` et `public.invitation_locations`. Chaque cas doit être vérifié selon le modèle d'accès attendu ; l'absence de policy peut être intentionnelle si l'accès est exclusivement assuré par une fonction contrôlée.
- 2 fonctions SECURITY DEFINER accessibles à `anon` : `get_public_feedback_form` et `submit_customer_feedback`. Elles correspondent au formulaire public d'avis ; la protection anti-abus et le rate limiting restent à vérifier.
- 45 fonctions SECURITY DEFINER accessibles à `authenticated` sont signalées. L'audit SQL compte 48 fonctions SECURITY DEFINER dans le schéma public ; les 48 ont un `search_path` fixé. Quatre fonctions n'appellent pas directement `auth.uid()` : `current_platform_admin_level`, `get_public_feedback_form`, `process_calendar_reminders` et `submit_customer_feedback`. Ces cas ont des usages particuliers, mais leurs ACL et contrôles d'appel doivent être examinés individuellement.
- La protection Auth contre les mots de passe compromis est désactivée sur le staging ; à activer avant une ouverture réelle.

### Vérification HTTP de la Preview

- La page publique d'accueil et la page de connexion répondent HTTP 200 et affichent leurs contenus attendus.
- Les routes protégées contrôlées (`/dashboard`, `/calendar`, `/preferences`, `/notifications`, `/connect`) retournent le shell de chargement de l'espace privé sans session de test.
- Aucun log runtime de niveau error/fatal n'a été retourné pour cette Preview sur la fenêtre de 30 minutes consultée.
- Ces vérifications HTTP ne constituent pas un test navigateur interactif ni un test authentifié. La connexion navigateur n'était pas disponible pendant cet audit.

### Conclusion et actions restantes

La protection SQL des colonnes financières est maintenant confirmée sur le staging, contrairement au constat historique du 14 décembre. Le document conserve ce constat comme historique, mais les privilèges actuels observés sont corrigés sur l'environnement isolé.

Restent bloquants avant validation complète : créer/activer des membres de test pour les rôles `manager`, `employee` et `viewer`, exécuter les scénarios PostgREST/RPC avec leurs vrais JWT, revoir les fonctions SECURITY DEFINER signalées, activer la protection des mots de passe compromis et effectuer les tests interactifs authentifiés. Ne pas appliquer ces changements au projet Supabase de production.


### Revue complémentaire des alertes SECURITY DEFINER et tables sans policy — 15 décembre 2026

Contrôles de privilèges effectués en lecture seule sur le staging :

- `private.document_counters`, `public.dailyflow_product_feedback` et `public.invitation_locations` ne disposent d'aucune policy RLS, mais les privilèges de table observés sont accordés uniquement à `service_role`. Aucun droit de table n'a été trouvé pour `anon` ou `authenticated`. L'alerte RLS sans policy est donc cohérente avec un accès serveur uniquement ; conserver cette restriction.
- `public.process_calendar_reminders()` est exécutable par `service_role` uniquement ; ni `anon` ni `authenticated` ne peuvent l'appeler. Le traitement planifié n'est donc pas exposé aux utilisateurs connectés.
- `public.current_platform_admin_level()` est accessible à `authenticated` et non à `anon`. Sa fonction SQL délègue à `private.current_platform_admin_level()` ; conserver l'examen de la fonction privée et de son contrôle d'identité.
- `public.get_public_feedback_form(uuid)` et `public.submit_customer_feedback(...)` sont exécutables par `anon` et `authenticated`, conformément au parcours public d'avis. Leur exposition est intentionnelle, mais leur résistance au spam, aux appels automatisés et à l'énumération d'organisations doit encore être validée.
- Les 45 fonctions SECURITY DEFINER signalées pour `authenticated` ne doivent pas être supprimées en bloc : plusieurs sont des RPC métier nécessaires. Chaque fonction doit être revue selon son contrôle `auth.uid()`, appartenance organisationnelle, permission métier, établissement et validation des paramètres. Les 48 fonctions SECURITY DEFINER du schéma public possèdent un `search_path` fixe.

### CI du commit d'audit

Le commit `de1a7832d6f42fd58ad52b53814528c0fe8f3a69` a passé ESLint, TypeScript, Vitest et la compilation Next.js. La mise à jour de ce document déclenche une nouvelle CI sur la branche d'intégration.


### Revue ciblée des fonctions du portail d'avis — 15 décembre 2026

Revue en lecture seule des définitions SQL réellement déployées sur `DailyFlow-Staging`, et comparaison avec les migrations du dépôt.

- `get_public_feedback_form(uuid)` est volontairement accessible à `anon` et `authenticated`. Elle renvoie le nom de l'organisation et les établissements actifs pour l'UUID fourni ; elle ne renvoie ni adresse e-mail de notification ni données d'avis.
- `submit_customer_feedback(...)` est volontairement accessible à `anon` et `authenticated`. Elle vérifie le champ honeypot `p_website`, les longueurs et formats, la note (1–5), le type d'avis, l'existence de l'organisation et l'appartenance de l'établissement à cette organisation avant insertion.
- Les deux fonctions ont `SECURITY DEFINER` avec `search_path` vide/fixé, et les ACL observées limitent l'exécution aux rôles explicitement attendus (`anon`, `authenticated`, `service_role` selon la fonction).
- Aucun mécanisme de limitation de débit, CAPTCHA ou vérification de défi n'apparaît dans ces définitions SQL ni dans la migration du portail. Le honeypot est une mesure anti-robot basique, pas une protection suffisante contre les soumissions automatisées ou le spam distribué.
- `submit_dailyflow_feedback(...)`, qui collecte les retours privés sur le produit DailyFlow, exige `auth.uid()` et la permission `members.manage`; son exécution est réservée à `authenticated`.

**Décision de sécurité :** ne pas ajouter un pseudo-rate-limit SQL basé uniquement sur l'organisation ou l'adresse e-mail, car cela pourrait bloquer les vrais clients et ne permet pas d'identifier de façon fiable l'adresse IP du demandeur depuis cet appel RPC. Avant ouverture publique du portail, placer la soumission derrière une couche serveur/Edge contrôlée qui applique un rate limit par IP et par fenêtre temporelle, un contrôle anti-automatisation (par exemple CAPTCHA/Turnstile si retenu), puis appelle la fonction SQL. Conserver les validations SQL existantes comme défense en profondeur.

Aucune modification de schéma ni aucune donnée n'a été écrite dans Supabase pendant cette revue.


### Mise en place du rate limit du portail public — 15 décembre 2026

Le portail public d'avis passe désormais par une limitation de débit côté serveur avant l'appel RPC d'insertion.

- Limite appliquée : 5 soumissions par empreinte IP et par fenêtre de 15 minutes.
- Le serveur lit l'adresse client depuis les en-têtes proxy `x-real-ip` ou `x-forwarded-for`, valide qu'il s'agit d'une IP, puis calcule une empreinte SHA-256 utilisant la clé service comme secret. L'adresse IP brute n'est pas enregistrée dans la table de limitation.
- Les compteurs sont stockés dans `private.customer_feedback_rate_limits`; la table n'est pas lisible par `anon` ni `authenticated`.
- La fonction `private.consume_customer_feedback_rate_limit(text)` est exécutable uniquement par `service_role`. En cas d'absence de clé de service, d'IP valide ou d'erreur RPC, la soumission échoue de façon fermée.
- Le visiteur reçoit un message indiquant de réessayer après 15 minutes.
- Le test staging a confirmé 5 autorisations consécutives puis un refus à la 6e tentative. L'empreinte de test a été supprimée après vérification.
- Migration `customer_feedback_rate_limiting` appliquée uniquement à `DailyFlow-Staging` (`katjcbyrkredpfytafue`). Aucune migration n'a été appliquée à la production.

**Limites restantes :** ce rate limit protège contre les rafales simples par IP, mais ne remplace pas un CAPTCHA/Turnstile ni une protection distribuée contre des réseaux de bots ou des adresses IP tournantes. La confiance dans les en-têtes IP dépend de la configuration du proxy d'hébergement et doit être validée sur le Preview Vercel avant ouverture publique.


### Ajustement d'intégration PostgREST du rate limit — 15 décembre 2026

La fonction de compteur reste dans le schéma privé. Un wrapper SQL `public.consume_customer_feedback_rate_limit(text)` a été ajouté pour permettre l'appel via Supabase RPC/PostgREST, tout en gardant les droits d'exécution exclusivement à `service_role`. Les rôles `anon` et `authenticated` ne peuvent pas exécuter le wrapper ni la fonction privée. Le wrapper a été créé dans le staging et sa migration correspondante est enregistrée dans le dépôt sous `20261215181000_expose_feedback_rate_limit_rpc.sql`.


**Durcissement de l'en-tête IP :** le serveur n'utilise désormais que `x-real-ip`, l'en-tête normalisé fourni par la plateforme d'hébergement. Le fallback `x-forwarded-for` a été retiré pour éviter de se fier à une valeur potentiellement fournie par le client. Si `x-real-ip` est absent ou invalide, la soumission est refusée par défaut.


### Durcissement des notifications du calendrier — 15 décembre 2026

Les notifications d'événements collectifs doivent respecter les permissions effectives de chaque membre, y compris les personnalisations de rôles propres à une entreprise.

- La fonction privée `private.user_has_permission(uuid, uuid, text)` vérifie le propriétaire, l'adhésion active, les permissions globales du rôle et les remplacements propres à l'organisation.
- Le traitement planifié `public.process_calendar_reminders()` ne crée les rappels d'événements collectifs que pour les membres ayant effectivement `calendar.read`. Les rappels personnels et attribués conservent leurs règles de destinataire.
- Les politiques RLS de `calendar_notifications` vérifient désormais également la visibilité de l'événement source et la permission correspondante avant de permettre la lecture ou le marquage comme lu.
- Vérification staging : politiques SELECT/UPDATE mises à jour ; l'appel direct à la fonction privée est refusé à `anon`, `authenticated` et `service_role` ; l'exécution du traitement des rappels reste réservée à `service_role`.
- Vérification logique staging : le propriétaire et le compte admin actif ont `calendar.read` effectif. Aucun compte manager/employé de test n'étant présent dans les adhésions actives, ces profils restent à valider avec des comptes de test dédiés.

Migration `20261215182000_secure_calendar_notification_permissions.sql` appliquée uniquement à `DailyFlow-Staging` (`katjcbyrkredpfytafue`). Production non modifiée.

**À terminer lors de la recette manuelle :** vérifier qu'un membre sans `calendar.read` ne voit pas les notifications d'événements collectifs, qu'un membre affecté reçoit son rappel attribué, et que le propriétaire conserve tous les rappels de l'entreprise.


### Révocation des accès calendrier après départ d'un membre — 15 décembre 2026

La revue a identifié qu'un ancien membre pouvait conserver l'accès à un événement personnel ou attribué via son ancien identifiant utilisateur, même après la désactivation de son adhésion.

- Ajout de `private.is_active_org_member(uuid, uuid)`, fonction privée vérifiant le propriétaire ou une adhésion active.
- Les politiques de lecture, modification et suppression des événements vérifient désormais que le membre est toujours actif dans l'entreprise.
- Les politiques de lecture et de mise à jour des notifications vérifient également l'adhésion active et la visibilité de l'événement source.
- La livraison individuelle d'un rappel et le traitement planifié vérifient que le destinataire est encore membre actif ; un ancien employé ne reçoit donc plus de rappels attribués ou personnels liés à l'entreprise.
- Les permissions d'appel direct de la fonction privée sont révoquées pour `anon`, `authenticated` et `service_role`. Elle est utilisée uniquement depuis les politiques RLS et les fonctions privilégiées.

Migration `20261215183000_revoke_calendar_access_after_membership_departure.sql` appliquée uniquement à `DailyFlow-Staging`. Vérification staging : les politiques SELECT/UPDATE/DELETE contiennent le contrôle d'adhésion active ; la fonction privée n'est pas exécutable directement par les rôles API ; la fonction de livraison individuelle vérifie l'adhésion active.

**À confirmer pendant la recette manuelle :** désactiver un compte de test ayant un événement personnel et un événement attribué, puis vérifier qu'il ne peut plus consulter les événements ni les notifications de cette entreprise.
