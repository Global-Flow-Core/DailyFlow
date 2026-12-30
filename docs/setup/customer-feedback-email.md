# Configuration des e-mails d'avis clients

La collecte des avis fonctionne indépendamment du fournisseur d'e-mail. Les avis sont enregistrés dans Supabase et visibles dans **Paramètres → Avis des clients**.

## Configuration nécessaire dans Vercel

Ajouter les variables suivantes au projet DailyFlow, dans les environnements Preview et Production selon le déploiement souhaité :

- `RESEND_API_KEY` : clé API privée créée dans le compte Resend.
- `DAILYFLOW_EMAIL_FROM` : expéditeur vérifié par Resend, par exemple `DailyFlow <avis@votre-domaine.com>`.
- `SUPABASE_SERVICE_ROLE_KEY` : clé service-role du projet Supabase correspondant. Cette clé doit rester strictement côté serveur et ne jamais porter le préfixe `NEXT_PUBLIC_`.

Le projet doit également disposer de `NEXT_PUBLIC_SUPABASE_URL`, déjà utilisé par l'application.

## Mise en service

1. Vérifier un domaine d'envoi dans Resend et créer une clé API.
2. Ajouter les variables ci-dessus dans Vercel.
3. Redéployer le projet Preview pour tester, puis configurer Production uniquement au moment de la mise en service.
4. Dans DailyFlow, ouvrir **Paramètres → Avis des clients**, renseigner l'adresse de réception et activer les notifications.
5. Envoyer un avis test depuis le lien public de l'entreprise et vérifier la réception du message.

Si l'envoi n'est pas configuré ou échoue, l'avis reste enregistré dans DailyFlow. Son statut de notification indique si l'e-mail a été envoyé, a échoué ou doit encore être configuré.

## Sécurité

- La clé Resend et la clé service-role sont lues uniquement dans le code serveur.
- Les formulaires publics ne reçoivent jamais l'adresse de notification privée de l'entreprise.
- Les écritures passent par des fonctions SQL contrôlées ; les visiteurs ne peuvent pas lire les avis déjà reçus.
- Les autorisations de consultation et de gestion sont séparées.
- Le formulaire public passe par une action serveur qui applique une limite de cinq envois par adresse IP sur quinze minutes.
- L'empreinte IP et le compteur sont conservés dans le schéma privé ; les visiteurs ne peuvent ni les lire ni les modifier.
- La fonction SQL d'enregistrement des avis est désormais exécutable uniquement par `service_role`. Un appel direct au RPC depuis le navigateur est refusé : l'action serveur doit d'abord appliquer la limite anti-abus.
- La fonction publique de lecture du formulaire ne renvoie que le nom public de l'entreprise et ses établissements actifs.

