import { describe, expect, it } from "vitest";

import { parseQuantity } from "./quantity";

describe("parseQuantity", () => {
  it("accepts positive quantities with up to three decimals", () => {
    expect(parseQuantity("2")).toBe(2);
    expect(parseQuantity("1,250")).toBe(1.25);
  });

  it("accepts negative values only for adjustments", () => {
    expect(parseQuantity("-2", true)).toBe(-2);
    expect(parseQuantity("-2")).toBeNull();
  });

  it("rejects zero, exponent notation and more than three decimals", () => {
    expect(parseQuantity("0")).toBeNull();
    expect(parseQuantity("1e3")).toBeNull();
    expect(parseQuantity("1.2345")).toBeNull();
  });
});
