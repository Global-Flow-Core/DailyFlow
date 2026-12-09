# DailyFlow

> Run your business. Master your flow.

DailyFlow est une plateforme SaaS de gestion d'entreprise, conçue pour les entreprises d'Afrique francophone avec une ambition internationale. Elle est multi-entreprises et multi-établissements : chaque entreprise peut gérer plusieurs sites, avec une vue consolidée au niveau de l'entreprise.

**État du projet :** fondations, commerce et premières fonctions financières implémentés. Le produit reste en construction ; les parcours réels d'inscription et certaines fonctions de lancement doivent encore être validés.

## Fonctionnalités actuellement intégrées

### Fondations
- Authentification Supabase par session serveur et cookies.
- Organisations, membres, rôles, permissions et établissements.
- Sélection sécurisée de l'entreprise et de l'établissement actif.
- Contrôle d'accès par entreprise, rôle, permission et établissement.

### Commerce
- Catégories et produits.
- Clients et fournisseurs.
- Stocks par établissement et journal des mouvements.
- Ventes en brouillon, finalisation atomique et paiements.

### Finance
- Dépenses et autres revenus.
- Budgets et suivi des réalisations.
- Factures, lignes de facture et paiements partiels.
- Devis, statuts et conversion atomique en facture.
- Rapport financier par période et par établissement, avec vue consolidée des établissements accessibles : encaissements confirmés des ventes, paiements de factures, autres revenus et dépenses.

Les ventes du point de vente et leurs paiements restent distincts des autres revenus et des paiements de factures afin d'éviter les doubles comptages.

### Ressources humaines
- Annuaire des employés avec matricule, coordonnées professionnelles, poste, département, contrat et statut.
- Affectation d'un employé à plusieurs établissements avec un établissement principal.
- Permissions RH dédiées et contrôle d'accès par établissement.

Les présences, congés, plannings, salaires et bulletins de paie restent à développer.

## Modules visibles dans l'application

Tableau de bord, établissements, produits, catégories, clients, fournisseurs, ventes, stock, finances, dépenses, revenus, budgets, factures, devis, rapports, employés, permissions, notifications, assistant IA, paramètres et abonnement.

La présence d'une page dans la navigation ne signifie pas que son backend métier est terminé. Les modules Employés/RH, Rapports avancés, Assistant IA et Abonnement restent à développer ou à connecter.

## Architecture technique

- Next.js 16 App Router, React 19 et TypeScript strict.
- Tailwind CSS 4 et composants UI internes.
- Supabase PostgreSQL et Auth, politiques RLS.
- Vercel pour les déploiements.
- Vitest pour les tests unitaires.
- Node.js 22.

## Principes de sécurité

- Les données métier sont isolées par organisation et, lorsque nécessaire, par établissement.
- RLS est activée sur les tables métier exposées.
- Les écritures sensibles passent par des fonctions RPC contrôlées ; les écritures directes du navigateur sont révoquées lorsque cela est nécessaire.
- Les fonctions SECURITY DEFINER sensibles utilisent un `search_path` vide et vérifient l'utilisateur, les permissions et l'accès à l'établissement.
- Les compteurs internes de factures/devis résident dans le schéma privé.
- Les montants sont stockés en unités mineures entières avec un code devise (XOF, XAF, NGN, GHS, KES, USD, EUR).

## Démarrage local

Prérequis : Node.js 22 et npm.

```bash
npm ci
cp .env.example .env.local
# Renseigner les variables Supabase nécessaires dans .env.local
npm run dev
```

## Vérifications

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Les clés secrètes (service role, paiement, IA) doivent rester côté serveur et ne jamais être préfixées par `NEXT_PUBLIC_`.

## Déploiement et services

- GitHub : [Global-Flow-Core/DailyFlow](https://github.com/Global-Flow-Core/DailyFlow)
- Vercel : projet `dailyflow`, production liée à `main`.
- Supabase : projet `DailyFlow` (référence conservée dans la configuration de déploiement, jamais dans le code client).

## Prochaines étapes

1. Finaliser l'alignement et la validation de l'historique des migrations Supabase Preview.
2. Activer la protection Supabase Auth contre les mots de passe compromis.
3. Tester les parcours Auth par e-mail sur un vrai compte de test.
4. Compléter les factures/devis (édition multi-lignes, PDF, taxes, annulation et corrections).
5. Développer RH, rapports avancés, assistant IA, abonnements et intégrations de paiement.
6. Effectuer des tests E2E multi-entreprises et multi-établissements avant ouverture commerciale.
