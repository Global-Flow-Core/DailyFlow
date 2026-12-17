import { describe, expect, it } from "vitest";

import { applyPersonalModulePermissions, expandPermissionAliases } from "./permissions";

describe("finance permission aliases", () => {
  it("adds both identifiers when the legacy singular code is granted", () => {
    expect(expandPermissionAliases(["finance.read", "sales.read"])).toEqual(
      new Set(["finance.read", "finances.read", "sales.read", "settings.read"]),
    );
  });

  it("adds both identifiers when the canonical plural code is granted", () => {
    expect(expandPermissionAliases(["finances.read"])).toEqual(
      new Set(["finance.read", "finances.read", "settings.read"]),
    );
  });

  it("does not grant finance access when neither identifier is present", () => {
    expect(expandPermissionAliases(["sales.read"])).toEqual(new Set(["sales.read", "settings.read"]));
  });
});

describe("personal module permissions", () => {
  it("keeps settings available to every active member", () => {
    expect(applyPersonalModulePermissions(["sales.read"], false)).toEqual(
      new Set(["sales.read", "settings.read"]),
    );
  });

  it("keeps the employee career area available even when the role omits it", () => {
    expect(applyPersonalModulePermissions(["sales.read"], true)).toEqual(
      new Set(["sales.read", "settings.read", "career.read"]),
    );
  });

  it("hides the personal career module from employers while preserving HR career permissions", () => {
    expect(applyPersonalModulePermissions(
      ["career.read", "career.manage", "career.employer.read", "recruitment.read", "settings.read"],
      false,
    )).toEqual(new Set(["career.manage", "career.employer.read", "recruitment.read", "settings.read"]));
  });

  it("does not grant employer career-management permissions to employees", () => {
    expect(applyPersonalModulePermissions(
      ["career.manage", "career.employer.read"],
      true,
    )).toEqual(new Set(["settings.read", "career.read"]));
  });
});
