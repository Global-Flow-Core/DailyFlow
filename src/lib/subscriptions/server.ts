import type { SupabaseClient } from "@supabase/supabase-js";

import { getSubscriptionPlan, type SubscriptionPlan } from "@/lib/subscriptions/plans";

type SubscriptionRow = {
  plan_code: string;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  max_locations_override: number | null;
};

type PlanRow = {
  code: string;
  name: string;
  monthly_price_xof: number | string | null;
  max_locations: number | null;
  features: Record<string, boolean>;
};

export type OrganizationSubscription = {
  plan: SubscriptionPlan;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  isUsingFreeFallback: boolean;
  features: Record<string, boolean>;
};

export async function getOrganizationSubscription(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<OrganizationSubscription> {
  const { data: subscription, error: subscriptionError } = await supabase
    .from("organization_subscriptions")
    .select("plan_code, status, current_period_end, cancel_at_period_end, max_locations_override")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (subscriptionError) {
    throw new Error("Impossible de charger l'abonnement de l'entreprise.");
  }

  const row = subscription as SubscriptionRow | null;
  const periodIsCurrent =
    row?.plan_code === "free" ||
    (!!row?.current_period_end &&
      new Date(row.current_period_end).getTime() > Date.now());
  const subscriptionIsActive =
    !!row &&
    (row.status === "active" || row.status === "trialing") &&
    periodIsCurrent;
  const effectivePlanCode = subscriptionIsActive ? row.plan_code : "free";

  const { data: planData, error: planError } = await supabase
    .from("subscription_plans")
    .select("code, name, monthly_price_xof, max_locations, features")
    .eq("code", effectivePlanCode)
    .maybeSingle();

  if (planError) {
    throw new Error("Impossible de charger les droits de l'abonnement.");
  }

  const planRow = planData as PlanRow | null;
  if (!planRow) {
    const fallback = getSubscriptionPlan("free");
    return {
      plan: fallback,
      status: "active",
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      isUsingFreeFallback: true,
      features: Object.fromEntries(fallback.featureCodes.map((code) => [code, true])),
    };
  }

  const catalogPlan = getSubscriptionPlan(planRow.code);
  const maxLocations = subscriptionIsActive
    ? row?.max_locations_override ?? planRow.max_locations
    : planRow.max_locations;

  return {
    plan: {
      ...catalogPlan,
      name: planRow.name,
      monthlyPriceXof:
        planRow.monthly_price_xof === null
          ? null
          : Number(planRow.monthly_price_xof),
      maxLocations,
    },
    status: subscriptionIsActive ? row.status : "active",
    currentPeriodEnd: subscriptionIsActive ? row.current_period_end : null,
    cancelAtPeriodEnd: subscriptionIsActive ? row.cancel_at_period_end : false,
    isUsingFreeFallback: !subscriptionIsActive && !!row && row.plan_code !== "free",
    features: planRow.features ?? {},
  };
}
