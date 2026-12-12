import Link from "next/link";

import {
  ArrowDownToLine,
  ArrowUpRight,
  BarChart3,
  Building2,
  Clock3,
  Download,
  FileText,
  Filter,
  Plus,
  Search,
  Sparkles,
  ShieldCheck,
} from "lucide-react";

import { ModuleCapabilities } from "@/components/module-capabilities";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PHASE_LABELS, type ModuleDef } from "@/config/modules";

type WorkspaceConfig = {
  intro: string;
  metrics: string[];
  columns: string[];
  action: string;
  emptyTitle: string;
  emptyDescription: string;
};

const CONFIG: Record<string, WorkspaceConfig> = {
  reports: {
    intro: "Retrouvez les indicateurs et analyses de votre entreprise au même endroit.",
    metrics: ["Rapports disponibles", "Période analysée", "Dernière mise à jour"],
    columns: ["Rapport", "Période", "Généré le", "Format"],
    action: "Générer un rapport",
    emptyTitle: "Vos rapports apparaîtront ici",
    emptyDescription: "Les rapports seront calculés à partir des données réelles de votre entreprise.",
  },
  sales: {
    intro: "Suivez vos ventes, vos encaissements et l'historique des opérations.",
    metrics: ["Ventes", "Montant des ventes", "Panier moyen"],
    columns: ["Référence", "Date", "Client", "Montant", "Statut"],
    action: "Nouvelle vente",
    emptyTitle: "Aucune vente enregistrée",
    emptyDescription: "Les ventes validées apparaîtront ici une fois le module connecté.",
  },
  products: {
    intro: "Centralisez votre catalogue, vos prix et les informations de vos produits.",
    metrics: ["Produits", "En stock", "Stock faible"],
    columns: ["Produit", "Référence", "Catégorie", "Prix", "Stock"],
    action: "Ajouter un produit",
    emptyTitle: "Votre catalogue est vide",
    emptyDescription: "Ajoutez vos produits lorsque la gestion des données sera activée.",
  },
  categories: {
    intro: "Classez vos produits pour organiser votre catalogue.",
    metrics: ["Catégories", "Produits classés", "Sans catégorie"],
    columns: ["Catégorie", "Description", "Produits associés", "Créée le"],
    action: "Nouvelle catégorie",
    emptyTitle: "Aucune catégorie créée",
    emptyDescription: "Vos catégories et leurs produits associés seront affichés ici.",
  },
  stock: {
    intro: "Visualisez les niveaux de stock, les mouvements et les alertes.",
    metrics: ["Références suivies", "Valeur du stock", "Alertes de stock"],
    columns: ["Produit", "Référence", "Stock disponible", "Seuil d'alerte", "État"],
    action: "Enregistrer un mouvement",
    emptyTitle: "Aucun mouvement de stock",
    emptyDescription: "Les quantités seront affichées après la création du catalogue et la connexion des données.",
  },
  customers: {
    intro: "Retrouvez les coordonnées et l'historique de vos clients.",
    metrics: ["Clients", "Clients actifs", "Nouveaux clients"],
    columns: ["Client", "Contact", "Dernière activité", "Ventes", "Statut"],
    action: "Ajouter un client",
    emptyTitle: "Aucun client enregistré",
    emptyDescription: "Les fiches clients et leur historique apparaîtront dans cette liste.",
  },
  suppliers: {
    intro: "Organisez vos partenaires et le suivi des approvisionnements.",
    metrics: ["Fournisseurs", "Approvisionnements", "En attente"],
    columns: ["Fournisseur", "Contact", "Dernier approvisionnement", "Statut"],
    action: "Ajouter un fournisseur",
    emptyTitle: "Aucun fournisseur enregistré",
    emptyDescription: "Vos fournisseurs et les informations de suivi seront regroupés ici.",
  },
  invoices: {
    intro: "Préparez vos factures et suivez les règlements et les impayés.",
    metrics: ["Factures", "Montant facturé", "En attente de paiement"],
    columns: ["N° facture", "Client", "Date", "Échéance", "Montant", "Statut"],
    action: "Créer une facture",
    emptyTitle: "Aucune facture créée",
    emptyDescription: "Les factures et leurs statuts de règlement seront affichés ici.",
  },
  quotes: {
    intro: "Préparez des propositions commerciales et suivez leur statut.",
    metrics: ["Devis", "Montant proposé", "En attente de réponse"],
    columns: ["N° devis", "Client", "Date", "Validité", "Montant", "Statut"],
    action: "Créer un devis",
    emptyTitle: "Aucun devis créé",
    emptyDescription: "Vos propositions commerciales apparaîtront ici après leur création.",
  },
  finances: {
    intro: "Suivez séparément la trésorerie, les dettes, les créances et le résultat.",
    metrics: ["Trésorerie", "Créances", "Dettes"],
    columns: ["Opération", "Catégorie", "Date", "Entrée", "Sortie"],
    action: "Nouvelle opération",
    emptyTitle: "Aucune opération financière",
    emptyDescription: "Les indicateurs seront calculés uniquement à partir des opérations enregistrées.",
  },
  expenses: {
    intro: "Classez les dépenses et gardez une vue claire sur les sorties d'argent.",
    metrics: ["Dépenses", "Montant total", "À catégoriser"],
    columns: ["Dépense", "Catégorie", "Date", "Mode de paiement", "Montant"],
    action: "Ajouter une dépense",
    emptyTitle: "Aucune dépense enregistrée",
    emptyDescription: "Vos dépenses apparaîtront ici avec leur catégorie et leur date.",
  },
  revenues: {
    intro: "Centralisez les revenus et rapprochez-les de vos factures.",
    metrics: ["Revenus", "Montant total", "À rapprocher"],
    columns: ["Revenu", "Origine", "Date", "Référence", "Montant"],
    action: "Ajouter un revenu",
    emptyTitle: "Aucun revenu enregistré",
    emptyDescription: "Les revenus confirmés et leur rapprochement seront visibles ici.",
  },
  budgets: {
    intro: "Définissez des budgets et comparez-les aux dépenses réelles.",
    metrics: ["Budgets", "Budget total", "Écarts à suivre"],
    columns: ["Budget", "Catégorie", "Période", "Prévu", "Dépensé"],
    action: "Créer un budget",
    emptyTitle: "Aucun budget défini",
    emptyDescription: "Vos budgets et les écarts seront calculés à partir des dépenses réelles.",
  },
  employees: {
    intro: "Organisez les informations de votre équipe et les accès des collaborateurs.",
    metrics: ["Membres", "Invitations en attente", "Rôles définis"],
    columns: ["Collaborateur", "E-mail", "Rôle", "Date d'arrivée", "Statut"],
    action: "Ajouter un membre",
    emptyTitle: "Votre équipe n'est pas encore configurée",
    emptyDescription: "Les collaborateurs seront affichés ici après la mise en place des comptes.",
  },
  permissions: {
    intro: "Définissez les rôles et les autorisations de chaque membre.",
    metrics: ["Rôles", "Membres", "Permissions"],
    columns: ["Rôle", "Membres associés", "Autorisations", "Dernière modification"],
    action: "Créer un rôle",
    emptyTitle: "Les rôles seront configurés ici",
    emptyDescription: "Aucune permission n'est appliquée pour le moment. Les accès seront sécurisés côté serveur.",
  },
  notifications: {
    intro: "Retrouvez les alertes importantes et les rappels de votre entreprise.",
    metrics: ["Notifications", "Non lues", "Alertes actives"],
    columns: ["Notification", "Type", "Date", "Priorité", "État"],
    action: "Configurer les alertes",
    emptyTitle: "Vous êtes à jour",
    emptyDescription: "Les alertes de stock, rappels et notifications apparaîtront ici lorsqu'ils seront activés.",
  },
};

const DEFAULT_CONFIG: WorkspaceConfig = {
  intro: "Retrouvez les informations et les outils de ce module.",
  metrics: ["Éléments", "En cours", "À traiter"],
  columns: ["Nom", "Description", "Date", "Statut"],
  action: "Créer",
  emptyTitle: "Aucun élément à afficher",
  emptyDescription: "Les informations apparaîtront ici lorsque le module sera connecté à vos données.",
};

function AssistantPreview() {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-gradient-to-br from-primary/8 via-card to-card">
        <div className="flex items-center gap-2 text-primary">
          <Sparkles className="size-5" aria-hidden="true" />
          <CardTitle>DailyFlow AI</CardTitle>
          <Badge variant="secondary">Aperçu</Badge>
        </div>
        <CardDescription>
          Un assistant conçu pour vous aider à comprendre votre activité et préparer vos décisions.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 pt-5 md:grid-cols-2">
        {[
          ["Analyser mon activité", "Synthèse des ventes, dépenses et tendances à partir des données disponibles."],
          ["Comprendre mes chiffres", "Explications simples des indicateurs financiers et commerciaux."],
          ["Préparer un rapport", "Aide à la préparation d'un rapport à partir de données vérifiées."],
          ["Garder le contrôle", "Toute action sensible demandera une confirmation explicite."],
        ].map(([title, description]) => (
          <div key={title} className="rounded-lg border bg-muted/30 p-4">
            <p className="font-medium">{title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
        ))}
        <div className="md:col-span-2">
          <Input disabled placeholder="L'assistant sera disponible après connexion des données et de l'API…" />
          <p className="mt-2 text-xs text-muted-foreground">Aucune conversation ni donnée n&apos;est envoyée pour le moment.</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SubscriptionPreview() {
  const plans = [
    {
      name: "Free",
      range: "1 à 2 établissements",
      price: "Gratuit",
      description: "Pour découvrir DailyFlow et gérer une petite activité.",
      features: [
        "Gestion des produits, ventes, stocks, clients et fournisseurs",
        "Devis, factures, revenus et dépenses",
        "Tableau de bord et rapports simples",
        "Comptes employeur et employés",
        "Rôles et permissions de base",
        "Assistant IA avec quota d'utilisation limité",
      ],
      featured: false,
    },
    {
      name: "Standard",
      range: "3 à 5 établissements",
      price: "15 000 FCFA",
      description: "Pour les entreprises qui développent leur présence.",
      features: [
        "Toutes les fonctions Free",
        "Gestion centralisée de 3 à 5 établissements",
        "Gestion avancée des employés et permissions personnalisées",
        "Rapports comparatifs entre établissements",
        "Alertes de stock et de dépenses",
        "Export PDF et Excel et historique des opérations",
        "Assistant IA avec capacité d'utilisation étendue",
      ],
      featured: false,
    },
    {
      name: "Premium",
      range: "6 à 15 établissements",
      price: "35 000 FCFA",
      description: "Pour les entreprises qui pilotent plusieurs sites.",
      features: [
        "Toutes les fonctions Standard",
        "Analyses graphiques avancées et comparaisons multi-sites",
        "Assistant IA avancé et recommandations",
        "Prévisions de ventes et de trésorerie",
        "Gestion RH et suivi des performances",
        "Automatisation des tâches répétitives",
        "Alertes intelligentes",
      ],
      featured: true,
    },
    {
      name: "Ultimate",
      range: "16 à 25 établissements",
      price: "65 000 FCFA",
      description: "Pour les organisations avec un réseau étendu.",
      features: [
        "Toutes les fonctions Premium",
        "IA avancée avec analyses prédictives",
        "Automatisations personnalisées",
        "Gestion budgétaire avancée",
        "Rapports consolidés pour toute l'entreprise",
        "Gestion avancée des équipes et responsabilités",
        "Journal d'audit détaillé et tableaux de bord personnalisables",
        "Gestion centralisée de plusieurs entreprises",
      ],
      featured: false,
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Des offres adaptées au nombre d&apos;établissements</CardTitle>
          <CardDescription>
            Abonnements mensuels par entreprise. Les établissements d&apos;un même compte sont regroupés dans un seul espace DailyFlow. Les fonctions IA et les outils disponibles évoluent selon la formule.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={plan.featured
                ? "flex h-full flex-col rounded-xl border-2 border-primary bg-primary/5 p-4 shadow-sm"
                : "flex h-full flex-col rounded-xl border bg-card p-4"}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{plan.name}</p>
                {plan.featured ? <Badge variant="default">Recommandé</Badge> : null}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{plan.range}</p>
              <p className="mt-5 text-xl font-semibold tracking-tight">{plan.price}</p>
              <p className="text-xs text-muted-foreground">par mois</p>
              <p className="mt-3 min-h-10 text-sm text-muted-foreground">{plan.description}</p>
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Offre Entreprise</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Plus de 25 établissements ou besoins spécifiques : toutes les fonctions Ultimate, intégrations API personnalisées, accompagnement prioritaire et options adaptées sur devis.
            </p>
          </div>
          <Badge variant="outline">Sur devis</Badge>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        Grille tarifaire validée pour présentation. Cette page reste informative : aucun paiement, quota IA contractuel ni changement d&apos;abonnement n&apos;est activé pour le moment. Les limites techniques et les droits devront être appliqués côté serveur avant la commercialisation.
      </p>
    </div>
  );
}

function SettingsPreview() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Configuration de l&apos;entreprise</CardTitle>
          <CardDescription>Les paramètres seront enregistrés dans l&apos;espace sécurisé de votre organisation.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {["Informations de l'entreprise", "Devise et fuseau horaire", "Langue de l'interface", "Taxes et préférences"].map((item) => (
            <div key={item} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
              <span className="min-w-0 flex-1 text-sm font-medium">{item}</span>
              <Badge variant="outline">À configurer</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">Rôles et permissions</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Gérez les accès des employés, leurs rôles et les établissements auxquels ils peuvent accéder.
              </p>
            </div>
          </div>
          <Button asChild className="shrink-0">
            <Link href="/permissions">Gérer les permissions</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function InvoiceDocumentPreview({ quote = false }: { quote?: boolean }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>{quote ? "Aperçu du devis" : "Aperçu de la facture"}</CardTitle>
            <CardDescription>Structure du document — informations à compléter plus tard.</CardDescription>
          </div>
          <Badge variant="outline">Maquette</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mx-auto max-w-2xl rounded-xl border bg-card p-5 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-6">
            <div>
              <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
                <Building2 className="size-5" aria-hidden="true" />
              </div>
              <p className="font-semibold">Votre entreprise</p>
              <p className="mt-1 text-xs text-muted-foreground">Coordonnées et informations légales</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-lg font-semibold uppercase tracking-wide">{quote ? "Devis" : "Facture"}</p>
              <p className="mt-1 text-xs text-muted-foreground">N° —</p>
              <p className="text-xs text-muted-foreground">Date —</p>
            </div>
          </div>
          <div className="grid gap-5 py-6 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Émetteur</p>
              <p className="text-sm">Informations de l&apos;entreprise</p>
              <p className="text-xs text-muted-foreground">Adresse · Contact · Identifiants</p>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Destinataire</p>
              <p className="text-sm">Client à renseigner</p>
              <p className="text-xs text-muted-foreground">Adresse · Contact</p>
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border">
            <div className="grid grid-cols-[1fr_70px_90px] gap-2 bg-muted/60 px-3 py-3 text-xs font-medium text-muted-foreground sm:grid-cols-[1fr_90px_110px_110px]">
              <span>Désignation</span><span className="text-right">Qté</span><span className="hidden text-right sm:block">Prix unitaire</span><span className="text-right">Total</span>
            </div>
            <div className="flex min-h-20 items-center justify-center px-3 text-xs text-muted-foreground">
              <FileText className="mr-2 size-4" aria-hidden="true" /> Les lignes du document apparaîtront ici
            </div>
          </div>
          <div className="ml-auto mt-5 max-w-xs space-y-2 border-t pt-4 text-sm">
            <div className="flex justify-between text-muted-foreground"><span>Sous-total</span><span>—</span></div>
            <div className="flex justify-between text-muted-foreground"><span>Taxes</span><span>—</span></div>
            <div className="flex justify-between border-t pt-2 font-semibold"><span>Total</span><span>—</span></div>
          </div>
          <p className="mt-6 border-t pt-4 text-center text-xs text-muted-foreground">Conditions et mentions légales à définir dans les paramètres de l&apos;entreprise.</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function ModuleWorkspace({ module: mod }: { module: ModuleDef }) {
  const config = CONFIG[mod.slug] ?? DEFAULT_CONFIG;
  const Icon = mod.icon;

  return (
    <div className="space-y-6">
      <PageHeader
        title={mod.label}
        description={config.intro}
        badge={<Badge variant="info">{PHASE_LABELS[mod.phase]}</Badge>}
        actions={
          <>
            <Button variant="outline" size="sm" disabled title="Disponible après connexion des données">
              <Download aria-hidden="true" /> Exporter
            </Button>
            <Button size="sm" disabled title="Disponible après connexion des données">
              <Plus aria-hidden="true" /> {config.action}
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {config.metrics.map((metric) => (
          <StatCard key={metric} title={metric} value="—" hint="Données non connectées" icon={Icon} />
        ))}
      </div>

      {mod.slug === "assistant" ? <AssistantPreview /> : null}
      {mod.slug === "subscription" ? <SubscriptionPreview /> : null}
      {mod.slug === "settings" ? <SettingsPreview /> : null}
      {mod.slug === "invoices" ? <InvoiceDocumentPreview /> : null}
      {mod.slug === "quotes" ? <InvoiceDocumentPreview quote /> : null}

      <ModuleCapabilities module={mod} />

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>{mod.slug === "reports" ? "Bibliothèque des rapports" : mod.slug === "notifications" ? "Centre de notifications" : "Vue détaillée"}</CardTitle>
              <CardDescription>{config.emptyDescription}</CardDescription>
            </div>
            <Badge variant="outline" className="gap-1.5">
              <Clock3 className="size-3" aria-hidden="true" /> Interface en préparation
            </Badge>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input className="pl-9" disabled placeholder="Recherche disponible après connexion…" />
            </div>
            <Button variant="outline" disabled>
              <Filter aria-hidden="true" /> Filtres
            </Button>
            <Button variant="outline" disabled>
              <ArrowDownToLine aria-hidden="true" /> Télécharger
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  {config.columns.map((column) => (
                    <th key={column} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={config.columns.length} className="px-4 py-12 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <span className="mb-3 flex size-11 items-center justify-center rounded-xl bg-secondary text-primary">
                        {mod.slug === "reports" ? <BarChart3 className="size-5" aria-hidden="true" /> : <Icon className="size-5" aria-hidden="true" />}
                      </span>
                      <p className="font-medium">{config.emptyTitle}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{config.emptyDescription}</p>
                      <p className="mt-3 text-xs text-muted-foreground">Aucune donnée fictive n&apos;est affichée.</p>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-lg border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
        <ArrowUpRight className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>Les actions sont volontairement désactivées. Elles seront activées après la mise en place des données, des droits d&apos;accès et des traitements métier.</p>
      </div>
    </div>
  );
}
