export type SubscriptionPlanCode = "free" | "standard" | "premium" | "ultimate" | "enterprise";

export type SubscriptionPlan = {
  code: SubscriptionPlanCode;
  name: string;
  range: string;
  monthlyPriceXof: number | null;
  priceLabel: string;
  maxLocations: number | null;
  description: string;
  features: string[];
  featureCodes: string[];
};

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    code: "free",
    name: "Free",
    range: "1 à 2 établissements",
    monthlyPriceXof: 0,
    priceLabel: "Gratuit",
    maxLocations: 2,
    description: "Pour découvrir DailyFlow et gérer une petite activité.",
    features: [
      "Gestion des produits, ventes, stocks, clients et fournisseurs",
      "Devis, factures, revenus et dépenses",
      "Tableau de bord et rapports simples",
      "Comptes employeur et employés",
      "Rôles et permissions de base",
      "Assistant IA avec utilisation limitée",
    ],
    featureCodes: [
      "dashboard.basic", "commerce.core", "finance.basic", "employees.basic",
      "permissions.basic", "reports.basic", "ai.basic",
    ],
  },
  {
    code: "standard",
    name: "Standard",
    range: "3 à 5 établissements",
    monthlyPriceXof: 15000,
    priceLabel: "15 000 FCFA",
    maxLocations: 5,
    description: "Pour les entreprises qui développent leur présence.",
    features: [
      "Toutes les fonctions Free",
      "Gestion centralisée de 3 à 5 établissements",
      "Permissions personnalisables",
      "Rapports comparatifs entre établissements",
      "Alertes de stock et de dépenses",
      "Export PDF et Excel et historique des opérations",
      "Assistant IA avec capacité d'utilisation étendue",
    ],
    featureCodes: [
      "dashboard.basic", "commerce.core", "finance.basic", "employees.basic",
      "permissions.basic", "reports.basic", "ai.basic", "locations.centralized",
      "permissions.custom", "reports.multi_location", "alerts.stock_expense",
      "exports.pdf_excel", "audit.history", "ai.standard",
    ],
  },
  {
    code: "premium",
    name: "Premium",
    range: "6 à 15 établissements",
    monthlyPriceXof: 35000,
    priceLabel: "35 000 FCFA",
    maxLocations: 15,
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
    featureCodes: [
      "dashboard.basic", "commerce.core", "finance.basic", "employees.basic",
      "permissions.basic", "reports.basic", "ai.basic", "locations.centralized",
      "permissions.custom", "reports.multi_location", "alerts.stock_expense",
      "exports.pdf_excel", "audit.history", "ai.standard", "analytics.advanced",
      "ai.advanced", "forecast.sales_cashflow", "hr.advanced",
      "employees.performance", "automation.standard", "alerts.smart",
    ],
  },
  {
    code: "ultimate",
    name: "Ultimate",
    range: "16 à 25 établissements",
    monthlyPriceXof: 65000,
    priceLabel: "65 000 FCFA",
    maxLocations: 25,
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
    featureCodes: [
      "dashboard.basic", "commerce.core", "finance.basic", "employees.basic",
      "permissions.basic", "reports.basic", "ai.basic", "locations.centralized",
      "permissions.custom", "reports.multi_location", "alerts.stock_expense",
      "exports.pdf_excel", "audit.history", "ai.standard", "analytics.advanced",
      "ai.advanced", "forecast.sales_cashflow", "hr.advanced",
      "employees.performance", "automation.standard", "alerts.smart",
      "ai.predictive", "automation.custom", "budgets.advanced",
      "reports.consolidated", "audit.detailed", "dashboards.custom",
      "organizations.multi_company",
    ],
  },
  {
    code: "enterprise",
    name: "Enterprise",
    range: "Plus de 25 établissements",
    monthlyPriceXof: null,
    priceLabel: "Sur devis",
    maxLocations: null,
    description: "Pour les grandes organisations et les besoins spécifiques.",
    features: [
      "Toutes les fonctions Ultimate",
      "Intégrations API personnalisées",
      "Accompagnement et assistance prioritaires",
      "Développements spécifiques selon les besoins",
      "Nombre d'établissements défini au contrat",
    ],
    featureCodes: [
      "dashboard.basic", "commerce.core", "finance.basic", "employees.basic",
      "permissions.basic", "reports.basic", "ai.basic", "locations.centralized",
      "permissions.custom", "reports.multi_location", "alerts.stock_expense",
      "exports.pdf_excel", "audit.history", "ai.standard", "analytics.advanced",
      "ai.advanced", "forecast.sales_cashflow", "hr.advanced",
      "employees.performance", "automation.standard", "alerts.smart",
      "ai.predictive", "automation.custom", "budgets.advanced",
      "reports.consolidated", "audit.detailed", "dashboards.custom",
      "organizations.multi_company", "integrations.api", "support.priority",
      "custom.development",
    ],
  },
];

export function getSubscriptionPlan(code: string | null | undefined): SubscriptionPlan {
  return SUBSCRIPTION_PLANS.find((plan) => plan.code === code) ?? SUBSCRIPTION_PLANS[0];
}

export function planHasFeature(code: string | null | undefined, featureCode: string): boolean {
  return getSubscriptionPlan(code).featureCodes.includes(featureCode);
}
