import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("fusionne les classes Tailwind en conflit (la dernière l'emporte)", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("ignore les valeurs vides ou fausses", () => {
    expect(cn("a", false, undefined, null, "b")).toBe("a b");
  });
});
