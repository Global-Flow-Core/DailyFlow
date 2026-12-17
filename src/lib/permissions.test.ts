import { describe, expect, it } from "vitest";

import { expandPermissionAliases } from "./permissions";

describe("finance permission aliases", () => {
  it("adds both identifiers when the legacy singular code is granted", () => {
    expect(expandPermissionAliases(["finance.read", "sales.read"])).toEqual(
      new Set(["finance.read", "finances.read", "sales.read"]),
    );
  });

  it("adds both identifiers when the canonical plural code is granted", () => {
    expect(expandPermissionAliases(["finances.read"])).toEqual(
      new Set(["finance.read", "finances.read"]),
    );
  });

  it("does not grant finance access when neither identifier is present", () => {
    expect(expandPermissionAliases(["sales.read"])).toEqual(new Set(["sales.read"]));
  });
});
