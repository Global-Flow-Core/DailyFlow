import { describe, expect, it } from "vitest";

import { getSubscriptionPlan, planHasFeature, SUBSCRIPTION_PLANS } from "./plans";

describe("catalogue des abonnements", () => {
  it("définit les cinq formules mensuelles et leurs limites d'établissements", () => {
    expect(SUBSCRIPTION_PLANS.map((plan) => [plan.code, plan.maxLocations])).toEqual([
      ["free", 2],
      ["standard", 5],
      ["premium", 15],
      ["ultimate", 25],
      ["enterprise", null],
    ]);
  });

  it("applique les tarifs mensuels validés", () => {
    expect(SUBSCRIPTION_PLANS.map((plan) => plan.monthlyPriceXof)).toEqual([
      0, 15000, 35000, 65000, null,
    ]);
  });

  it("ajoute progressivement les fonctionnalités avancées", () => {
    expect(planHasFeature("free", "ai.basic")).toBe(true);
    expect(planHasFeature("free", "analytics.advanced")).toBe(false);
    expect(planHasFeature("standard", "exports.pdf_excel")).toBe(true);
    expect(planHasFeature("premium", "forecast.sales_cashflow")).toBe(true);
    expect(planHasFeature("ultimate", "ai.predictive")).toBe(true);
    expect(planHasFeature("enterprise", "integrations.api")).toBe(true);
  });

  it("retombe sur Free pour un code inconnu", () => {
    expect(getSubscriptionPlan("unknown").code).toBe("free");
  });
});
