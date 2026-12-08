import {
  ArrowDownToLine,
  ArrowUpRight,
  BarChart3,
  CircleHelp,
  Clock3,
  Download,
  Filter,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";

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
          <p className="mt-2 text-xs text-muted-foreground">Aucune conversation ni donnée n'est envoyée pour le moment.</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SubscriptionPreview() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Gestion de votre abonnement</CardTitle>
        <CardDescription>
          Cette interface accueillera les offres, les limites d'utilisation et l'historique de facturation.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3">
        {["Offre et fonctionnalités", "Utilisation et limites", "Facturation et paiements"].map((item) => (
          <div key={item} className="rounded-lg border bg-muted/30 p-4">
            <div className="mb-3 flex size-9 items-center justify-center rounded-lg bg-secondary text-primary">
              <CircleHelp className="size-4" aria-hidden="true" />
            </div>
            <p className="font-medium">{item}</p>
            <p className="mt-1 text-sm text-muted-foreground">Disponible après activation du module.</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SettingsPreview() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Configuration de l'entreprise</CardTitle>
        <CardDescription>Les paramètres seront enregistrés dans l'espace sécurisé de votre organisation.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        {["Informations de l'entreprise", "Devise et fuseau horaire", "Langue de l'interface", "Taxes et préférences"].map((item) => (
          <div key={item} className="flex items-center justify-between gap-3 rounded-lg border p-4">
            <span className="text-sm font-medium">{item}</span>
            <Badge variant="outline">À configurer</Badge>
          </div>
        ))}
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
                      <p className="mt-3 text-xs text-muted-foreground">Aucune donnée fictive n'est affichée.</p>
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
        <p>Les actions sont volontairement désactivées. Elles seront activées après la mise en place des données, des droits d'accès et des traitements métier.</p>
      </div>
    </div>
  );
}
