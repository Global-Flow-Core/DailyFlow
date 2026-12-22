import {
  Bell,
  Boxes,
  BriefcaseBusiness,
  ChartColumn,
  CalendarDays,
  CreditCard,
  ClipboardList,
  FileText,
  Landmark,
  MapPinned,
  MessageSquare,
  LayoutDashboard,
  Package,
  PiggyBank,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Tags,
  Target,
  TrendingDown,
  TrendingUp,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

export type ModuleGroupKey = "pilotage" | "commerce" | "finances" | "entreprise" | "compte";
export type PhaseNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type ModuleDef = {
  /** Segment d'URL (ex. « sales » pour /sales). */
  slug: string;
  label: string;
  /** Libellé court pour la barre de navigation mobile. */
  shortLabel?: string;
  icon: LucideIcon;
  group: ModuleGroupKey;
  /** Phase du plan de développement dans laquelle le module est construit. */
  phase: PhaseNumber;
  description: string;
  /** Fonctionnalités prévues (décrites dans le cahier des charges). */
  features: string[];
};

export const MODULE_GROUPS: { key: ModuleGroupKey; label: string }[] = [
  { key: "pilotage", label: "Pilotage" },
  { key: "commerce", label: "Commerce" },
  { key: "finances", label: "Finances" },
  { key: "entreprise", label: "Entreprise" },
  { key: "compte", label: "Compte" },
];

export const PHASE_LABELS: Record<PhaseNumber, string> = {
  1: "Phase 1 — Fondations",
  2: "Phase 2 — Commerce",
  3: "Phase 3 — Finances",
  4: "Phase 4 — Entreprise",
  5: "Phase 5 — Intelligence",
  6: "Phase 6 — Monétisation",
};

export const MODULES: ModuleDef[] = [
  {
    slug: "dashboard",
    label: "Tableau de bord",
    shortLabel: "Accueil",
    icon: LayoutDashboard,
    group: "pilotage",
    phase: 1,
    description: "Vue d'ensemble de votre activité.",
    features: ["Indicateurs clés calculés sur vos données réelles", "Graphiques interactifs"],
  },
  {
    slug: "calendar",
    label: "Calendrier",
    shortLabel: "Agenda",
    icon: CalendarDays,
    group: "entreprise",
    phase: 1,
    description: "Calendrier de l’entreprise et agenda individuel des membres.",
    features: ["Événements collectifs et personnels", "Rappels et notifications", "Affectation d’événements aux membres"],
  },
  {
    slug: "reports",
    label: "Rapports",
    icon: ChartColumn,
    group: "pilotage",
    phase: 3,
    description: "Rapports de ventes, de finances et de stock.",
    features: ["Rapports financiers", "Analyse des ventes", "Export des rapports"],
  },
  {
    slug: "tasks",
    label: "Tâches",
    shortLabel: "Tâches",
    icon: ClipboardList,
    group: "entreprise",
    phase: 4,
    description: "Affectation, suivi et réalisation des tâches par établissement.",
    features: ["Affectation à un employé actif", "Priorités et échéances", "Progression et statuts", "Accès limité aux tâches autorisées"],
  },
  {
    slug: "goals",
    label: "Objectifs",
    shortLabel: "Objectifs",
    icon: Target,
    group: "pilotage",
    phase: 4,
    description: "Objectifs de l'entreprise et suivi des résultats.",
    features: ["Objectifs par établissement", "Suivi manuel ou automatique des ventes", "Progression, échéances et alertes de retard"],
  },
  {
    slug: "assistant",
    label: "Assistant IA",
    icon: Sparkles,
    group: "pilotage",
    phase: 5,
    description: "DailyFlow AI : analyses à partir des données de votre entreprise.",
    features: [
      "Analyse des ventes et résumé des dépenses",
      "Produits performants et tendances",
      "Préparation de rapports",
      "Confirmation avant toute action sensible",
    ],
  },
  {
    slug: "sales",
    label: "Ventes",
    shortLabel: "Ventes",
    icon: ShoppingCart,
    group: "commerce",
    phase: 2,
    description: "Ventes, remises, taxes, retours et historique.",
    features: [
      "Calcul automatique des totaux",
      "Remises et taxes configurables",
      "Historique des ventes",
      "Retours et annulations",
    ],
  },
  {
    slug: "products",
    label: "Produits",
    icon: Package,
    group: "commerce",
    phase: 2,
    description: "Catalogue produits et tarification.",
    features: ["Fiches produits et prix", "Rattachement aux catégories", "Seuils de stock"],
  },
  {
    slug: "categories",
    label: "Catégories",
    icon: Tags,
    group: "commerce",
    phase: 2,
    description: "Organisation du catalogue par catégories.",
    features: ["Création et classement des catégories", "Rattachement des produits"],
  },
  {
    slug: "stock",
    label: "Stocks",
    shortLabel: "Stocks",
    icon: Boxes,
    group: "commerce",
    phase: 2,
    description: "Niveaux de stock, mouvements et alertes.",
    features: [
      "Décrémentation après validation d'une vente",
      "Réintégration après retour validé",
      "Historique des mouvements",
      "Alertes de stock faible",
    ],
  },
  {
    slug: "customers",
    label: "Clients",
    icon: Users,
    group: "commerce",
    phase: 2,
    description: "Fiches clients et historique des échanges.",
    features: ["Fiches clients", "Historique des ventes par client"],
  },
  {
    slug: "suppliers",
    label: "Fournisseurs",
    icon: Truck,
    group: "commerce",
    phase: 2,
    description: "Fournisseurs et approvisionnements.",
    features: ["Fiches fournisseurs", "Suivi des approvisionnements"],
  },
  {
    slug: "invoices",
    label: "Factures",
    icon: Receipt,
    group: "finances",
    phase: 3,
    description: "Facturation, paiements partiels et impayés.",
    features: [
      "Création et numérotation",
      "Modification contrôlée",
      "Export PDF",
      "Paiements partiels et complets",
      "Suivi des impayés",
    ],
  },
  {
    slug: "quotes",
    label: "Devis",
    icon: FileText,
    group: "finances",
    phase: 3,
    description: "Devis destinés à vos clients.",
    features: ["Création de devis", "Suivi de leur statut"],
  },
  {
    slug: "finances",
    label: "Finances",
    shortLabel: "Finances",
    icon: Landmark,
    group: "finances",
    phase: 3,
    description: "Trésorerie, dettes, créances et rapports financiers.",
    features: [
      "Trésorerie",
      "Dettes et créances",
      "Rapports financiers",
      "Distinction entre chiffre d'affaires, trésorerie et résultat",
    ],
  },
  {
    slug: "expenses",
    label: "Dépenses",
    icon: TrendingDown,
    group: "finances",
    phase: 3,
    description: "Suivi des dépenses de l'entreprise.",
    features: ["Enregistrement des dépenses", "Classement par catégorie"],
  },
  {
    slug: "revenues",
    label: "Revenus",
    icon: TrendingUp,
    group: "finances",
    phase: 3,
    description: "Suivi des revenus de l'entreprise.",
    features: ["Enregistrement des revenus", "Rapprochement avec les factures"],
  },
  {
    slug: "budgets",
    label: "Budgets",
    icon: PiggyBank,
    group: "finances",
    phase: 3,
    description: "Budgets et suivi des écarts.",
    features: ["Budgets par catégorie", "Suivi des dépenses par rapport au budget"],
  },
  {
    slug: "locations",
    label: "Établissements",
    shortLabel: "Sites",
    icon: MapPinned,
    group: "entreprise",
    phase: 1,
    description: "Basculer entre les établissements accessibles et gérer les sites de l'entreprise.",
    features: ["Sélection de l'établissement actif", "Données et opérations limitées au site sélectionné", "Gestion des établissements selon les permissions"],
  },
  {
    slug: "members",
    label: "Membres et accès",
    icon: Users,
    group: "entreprise",
    phase: 4,
    description: "Membres, invitations et établissements autorisés.",
    features: ["Annuaire des membres", "Suivi des invitations", "Affectations aux établissements"],
  },
  {
    slug: "employees",
    label: "Employés",
    icon: BriefcaseBusiness,
    group: "entreprise",
    phase: 4,
    description: "Équipe et fiches employés.",
    features: ["Fiches employés", "Rattachement aux rôles"],
  },
  {
    slug: "hr",
    label: "Gestion RH",
    shortLabel: "Gestion RH",
    icon: BriefcaseBusiness,
    group: "entreprise",
    phase: 4,
    description: "Suivi des présences, congés, évaluations et dossiers RH des établissements autorisés.",
    features: ["Suivi des présences", "Validation des congés", "Évaluations professionnelles", "Association des comptes employés"],
  },
  {
    slug: "myhr",
    label: "Mon espace RH",
    shortLabel: "Mon RH",
    icon: BriefcaseBusiness,
    group: "entreprise",
    phase: 4,
    description: "Vos présences, congés et évaluations professionnelles.",
    features: ["Pointage arrivée et départ", "Demandes de congés", "Historique personnel", "Évaluations personnelles"],
  },
  {
    slug: "career",
    label: "Carrière",
    shortLabel: "Carrière",
    icon: BriefcaseBusiness,
    group: "entreprise",
    phase: 4,
    description: "Espace professionnel personnel : expériences vérifiées et évaluations.",
    features: ["Historique professionnel", "Évaluations et droit de réponse", "Partage contrôlé du profil"],
  },
  {
    slug: "recruitment",
    label: "Recrutement",
    shortLabel: "Recrutement",
    icon: Users,
    group: "entreprise",
    phase: 4,
    description: "Offres d’emploi, candidatures et suivi du processus de recrutement.",
    features: ["Publication des offres", "Suivi des candidatures", "Étapes de sélection et embauche"],
  },
  {
    slug: "contracts",
    label: "Contrats",
    shortLabel: "Contrats",
    icon: FileText,
    group: "entreprise",
    phase: 4,
    description: "Gestion des contrats de travail et de leurs échéances.",
    features: ["Types de contrats", "Dates et références", "Statuts et échéances", "Accès individuel employé"],
  },
  {
    slug: "permissions",
    label: "Permissions",
    icon: ShieldCheck,
    group: "entreprise",
    phase: 4,
    description: "Rôles et permissions par membre.",
    features: ["Rôles et permissions", "Contrôle d'accès appliqué côté serveur"],
  },
  {
    slug: "connect",
    label: "DailyFlow Connect",
    shortLabel: "Connect",
    icon: MessageSquare,
    group: "entreprise",
    phase: 4,
    description: "Communication interne, annonces, conversations et sondages d'équipe.",
    features: [
      "Annonces officielles de l'employeur par entreprise ou établissement",
      "Conversations individuelles et groupes selon les affectations",
      "Sondages avec dates de clôture et résultats selon les règles de confidentialité",
      "Accusés de lecture, notifications et signalement des messages",
      "Historique des échanges et modération par les personnes autorisées",
    ],
  },
  {
    slug: "notifications",
    label: "Notifications",
    icon: Bell,
    group: "entreprise",
    phase: 4,
    description: "Alertes et rappels de l'entreprise.",
    features: ["Alertes de stock faible", "Rappels d'impayés"],
  },
  {
    slug: "settings",
    label: "Paramètres",
    icon: Settings,
    group: "compte",
    phase: 1,
    description: "Paramètres personnels et paramètres de l'entreprise selon les droits de chaque utilisateur.",
    features: ["Coordonnées et préférences personnelles", "Personnalisation de l'interface", "Informations de l'entreprise selon les autorisations", "Langue, devise et fuseau horaire selon les autorisations"],
  },
  {
    slug: "subscription",
    label: "Abonnements",
    icon: CreditCard,
    group: "compte",
    phase: 6,
    description: "Forfait, facturation et utilisation.",
    features: [
      "Choix du forfait",
      "Paiement vérifié côté serveur",
      "Historique des transactions",
      "Gestion des échecs de paiement et des périodes de grâce",
    ],
  },
];

/** Modules sans page dédiée : ils utilisent la page « module en préparation ». */
export const PLACEHOLDER_MODULES = MODULES.filter((m) => m.slug !== "dashboard");

/** Permission minimale requise pour afficher un module dans la navigation. */
export function moduleReadPermission(slug: string): string {
  return `${slug}.read`;
}

export function getModuleBySlug(slug: string): ModuleDef | undefined {
  return MODULES.find((m) => m.slug === slug);
}

/** Retourne le module ou lève une erreur : un slug inconnu est une erreur de programmation. */
export function requireModule(slug: string): ModuleDef {
  const found = getModuleBySlug(slug);
  if (!found) throw new Error(`Module inconnu : ${slug}`);
  return found;
}

export function modulesInGroup(group: ModuleGroupKey): ModuleDef[] {
  return MODULES.filter((m) => m.group === group);
}

export function moduleHref(m: ModuleDef): string {
  return `/${m.slug}`;
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
