/**
 * DailyFlow organization subscription tiers.
 *
 * Prices are monthly in XOF. Standard and Premium remain proposals until
 * explicitly approved by the product owner; they must not be used to charge.
 */
export type SubscriptionTier = {
  code: "free" | "standard" | "premium" | "ultimate" | "enterprise";
  name: string;
  minLocations: number;
  maxLocations: number | null;
  monthlyPriceXof: number | null;
  proposedMonthlyPriceXof?: number;
  priceStatus: "confirmed" | "pending_confirmation" | "quote";
};

export const SUBSCRIPTION_TIERS: readonly SubscriptionTier[] = [
  {
    code: "free",
    name: "Free",
    minLocations: 1,
    maxLocations: 2,
    monthlyPriceXof: 0,
    priceStatus: "confirmed",
  },
  {
    code: "standard",
    name: "Standard",
    minLocations: 3,
    maxLocations: 5,
    monthlyPriceXof: null,
    proposedMonthlyPriceXof: 15_000,
    priceStatus: "pending_confirmation",
  },
  {
    code: "premium",
    name: "Premium",
    minLocations: 6,
    maxLocations: 15,
    monthlyPriceXof: null,
    proposedMonthlyPriceXof: 35_000,
    priceStatus: "pending_confirmation",
  },
  {
    code: "ultimate",
    name: "Ultime",
    minLocations: 16,
    maxLocations: 25,
    monthlyPriceXof: 65_000,
    priceStatus: "confirmed",
  },
  {
    code: "enterprise",
    name: "Entreprise",
    minLocations: 26,
    maxLocations: null,
    monthlyPriceXof: null,
    priceStatus: "quote",
  },
] as const;

export function getSubscriptionTier(locationCount: number): SubscriptionTier {
  const safeCount = Math.max(1, Math.floor(locationCount));
  return (
    SUBSCRIPTION_TIERS.find(
      (tier) =>
        safeCount >= tier.minLocations &&
        (tier.maxLocations === null || safeCount <= tier.maxLocations),
    ) ?? SUBSCRIPTION_TIERS[SUBSCRIPTION_TIERS.length - 1]
  );
}

export function formatXofMonthly(amount: number): string {
  return new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 0,
  }).format(amount) + " FCFA/mois";
}
