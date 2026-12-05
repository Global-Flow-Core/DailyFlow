# DailyFlow

> Run your business. Master your flow.

Plateforme SaaS de gestion d'entreprise (ventes, stocks, factures, finances, assistant IA), multi-entreprises,
conçue d'abord pour l'Afrique francophone (lancement en Côte d'Ivoire) puis l'international.

**État : en construction.** Seule la Phase 1A (design system et structure de l'application) est réalisée.
Aucune fonctionnalité métier n'existe encore : les modules affichent une page « en préparation » et le
tableau de bord n'affiche aucune donnée. Voir [`TASKS.md`](./TASKS.md) pour le suivi détaillé.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind CSS 4 · composants shadcn/ui (écrits à la main,
voir « Notes ») · Lucide · Supabase (PostgreSQL, Auth, Storage, RLS) · Vercel · Vitest + Testing Library.

## Démarrage

Prérequis : Node.js 22 (voir `engines` dans `package.json`) et npm.

```bash
npm install
cp .env.example .env.local   # puis renseigner les valeurs Supabase
npm run dev                  # http://localhost:3000
```

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm start` | Build et exécution en production |
| `npm run typecheck` | Vérification TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Tests unitaires et de composants (Vitest) |

## Variables d'environnement

Voir `.env.example`. Règles impératives :

- seules `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` sont publiques (la sécurité repose sur la RLS) ;
- `SUPABASE_SERVICE_ROLE_KEY`, les clés Flutterwave et la clé OpenAI restent **côté serveur uniquement**, jamais
  préfixées par `NEXT_PUBLIC_` ;
- `.env.local` n'est jamais versionné.

## Structure

```
src/
  app/
    layout.tsx, globals.css       thème, polices, design tokens
    page.tsx                      page d'accueil
    (app)/                        application : sidebar, topbar, navigation mobile
      dashboard/                  tableau de bord (aucune donnée tant que les modules n'existent pas)
      <module>/page.tsx           une page par module (19 modules « en préparation »)
    (dev)/design-system/          référence visuelle, 404 en production
  components/ui/                  Button, Card, Badge, Input, Skeleton, Sheet
  components/layout/              sidebar, topbar, navigation mobile
  config/modules.ts               source unique des 20 modules (navigation, phase, fonctionnalités prévues)
  lib/                            utilitaires (cn, formatage monétaire multi-devises)
```

## Design system

Identité : **bleu nuit profond** (barre latérale, texte), **bleu électrique** (actions), blanc et gris bleutés
(surfaces). Couleurs fonctionnelles réservées aux états : succès, avertissement, information, erreur.
Modes clair et sombre (classe `.dark`, bascule dans l'en-tête). Tous les tokens sont définis dans
`src/app/globals.css` ; la page `/design-system` (hors production) les présente. Les animations respectent
`prefers-reduced-motion`.

## Montants et devises

Chaque montant sera stocké en plus petite unité de la devise (entier) avec son code devise (`XOF`, `XAF`, `NGN`,
`GHS`, `KES`, `USD`, `EUR`). `src/lib/money.ts` gère la conversion et l'affichage. XOF/XAF n'ont pas de décimales.

## Notes

- La CLI shadcn n'a pas pu être utilisée (registre inaccessible depuis l'environnement de développement) : les
  composants de `components/ui` sont écrits à la main dans le style shadcn/ui, avec `components.json` pour
  que la CLI puisse en ajouter d'autres depuis une machine ayant accès au registre (non vérifié).
- `package-lock.json` n'est pas encore versionné (trop volumineux pour l'outil d'envoi utilisé) : à commiter
  depuis une machine locale après `npm install`.
