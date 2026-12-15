# Retours des entreprises sur DailyFlow

## Objectif
Recueillir les retours privés des propriétaires et administrateurs des entreprises clientes sur DailyFlow lui-même, et non les avis des consommateurs finaux de ces entreprises.

## Parcours
- Entrée : Paramètres → Donner mon avis sur DailyFlow.
- Accès : propriétaire ou administrateur de l'organisation active.
- Formulaire : catégorie, note de 1 à 5 et message de 10 à 5 000 caractères.
- Contexte joint : organisation, compte utilisateur, établissement actif, date et identifiant du retour.
- Stockage central : table dailyflow_product_feedback, inaccessible directement aux comptes clients.
- Notification : e-mail central via Resend si RESEND_API_KEY, DAILYFLOW_EMAIL_FROM et DAILYFLOW_FEEDBACK_EMAIL sont configurés dans Vercel.

## Confidentialité et sécurité
- Soumission par RPC SECURITY DEFINER avec authentification et permission members.manage.
- Aucun accès direct SELECT/INSERT/UPDATE/DELETE depuis les comptes clients.
- Les retours ne sont jamais visibles par les clients des entreprises.
- L'échec d'envoi de l'e-mail ne supprime pas le retour enregistré.

## État et prérequis
- Interface, action serveur et migration SQL préparées dans la branche d'intégration.
- Migration non appliquée à Supabase.
- Configurer les trois variables Resend dans Vercel Preview puis Production après validation.
- Prévoir une console privée Global Flow Core IX pour consulter, trier et suivre les retours par statut.
