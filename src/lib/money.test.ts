import { describe, expect, it } from "vitest";

import { SUPPORTED_CURRENCIES, currencyExponent, formatMoney, fromMinorUnits, parseMajorToMinor } from "./money";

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

describe("parseMajorToMinor", () => {
  it("convertit les montants XOF sans décimales", () => {
    expect(parseMajorToMinor("125000", "XOF")).toBe(125000);
    expect(parseMajorToMinor("125000.0", "XOF")).toBe(null);
  });

  it("convertit exactement les décimales des devises à deux chiffres", () => {
    expect(parseMajorToMinor("1234.56", "EUR")).toBe(123456);
    expect(parseMajorToMinor("0.01", "USD")).toBe(1);
    expect(parseMajorToMinor("0.10", "GHS")).toBe(10);
  });

  it("refuse les précisions excessives, les formats invalides et les dépassements", () => {
    expect(parseMajorToMinor("1.001", "EUR")).toBe(null);
    expect(parseMajorToMinor("-1", "EUR")).toBe(null);
    expect(parseMajorToMinor("1e3", "EUR")).toBe(null);
    expect(parseMajorToMinor("90071992547409.92", "EUR")).toBe(null);
  });

  it("accepte zéro pour les remises", () => {
    expect(parseMajorToMinor("0", "XOF")).toBe(0);
    expect(parseMajorToMinor("0.00", "EUR")).toBe(0);
  });
});
