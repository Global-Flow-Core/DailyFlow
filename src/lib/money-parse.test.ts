import { describe, expect, it } from "vitest";

import { parseMoneyToMinor } from "./money";

describe("parseMoneyToMinor", () => {
  it("keeps XOF as whole units", () => {
    expect(parseMoneyToMinor("12500", "XOF")).toBe(12500);
    expect(parseMoneyToMinor("12.5", "XOF")).toBeNull();
  });

  it("converts currencies with two decimal places", () => {
    expect(parseMoneyToMinor("12.5", "USD")).toBe(1250);
    expect(parseMoneyToMinor("12.345", "USD")).toBeNull();
  });

  it("rejects invalid or unsafe values", () => {
    expect(parseMoneyToMinor("-1", "EUR")).toBeNull();
    expect(parseMoneyToMinor("1e6", "EUR")).toBeNull();
    expect(parseMoneyToMinor("999999999999999999", "XOF")).toBeNull();
  });
});
