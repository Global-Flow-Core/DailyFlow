import { describe, expect, it } from "vitest";

import { SUPPORTED_CURRENCIES, currencyExponent, formatMoney, fromMinorUnits } from "./money";

// Intl insère des espaces insécables : on les normalise pour comparer.
const normalize = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

describe("currencyExponent", () => {
  it("vaut 0 pour XOF et XAF (pas de décimales)", () => {
    expect(currencyExponent("XOF")).toBe(0);
    expect(currencyExponent("XAF")).toBe(0);
  });

  it("vaut 2 pour NGN, GHS, KES, USD et EUR", () => {
    for (const currency of ["NGN", "GHS", "KES", "USD", "EUR"] as const) {
      expect(currencyExponent(currency)).toBe(2);
    }
  });

  it("couvre les 7 devises du cahier des charges", () => {
    expect([...SUPPORTED_CURRENCIES].sort()).toEqual(["EUR", "GHS", "KES", "NGN", "USD", "XAF", "XOF"]);
  });
});

describe("fromMinorUnits", () => {
  it("ne divise pas les montants XOF", () => {
    expect(fromMinorUnits(1500, "XOF")).toBe(1500);
  });

  it("divise par 100 les montants EUR", () => {
    expect(fromMinorUnits(123456, "EUR")).toBe(1234.56);
  });

  it("accepte les bigint", () => {
    expect(fromMinorUnits(BigInt(250000), "USD")).toBe(2500);
  });
});

describe("formatMoney", () => {
  it("formate un montant XOF en F CFA sans décimales", () => {
    expect(normalize(formatMoney(1500000, "XOF"))).toBe("1 500 000 F CFA");
  });

  it("formate un montant EUR avec deux décimales (fr-FR)", () => {
    expect(normalize(formatMoney(123456, "EUR"))).toBe("1 234,56 €");
  });

  it("respecte la locale demandée", () => {
    expect(normalize(formatMoney(123456, "USD", "en-US"))).toBe("$1,234.56");
  });

  it("conserve le signe d'un montant négatif", () => {
    expect(normalize(formatMoney(-5000, "XOF"))).toContain("5 000 F CFA");
    expect(formatMoney(-5000, "XOF").startsWith("-")).toBe(true);
  });
});
