import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  MODULES,
  MODULE_GROUPS,
  PHASE_LABELS,
  PLACEHOLDER_MODULES,
  getModuleBySlug,
  isActivePath,
  requireModule,
  modulesInGroup,
  moduleReadPermission,
} from "./modules";

// Les modules exigés par le cahier des charges.
const REQUIRED_SLUGS = [
  "dashboard", "calendar", "sales", "products", "categories", "stock", "customers", "suppliers",
  "invoices", "quotes", "finances", "expenses", "revenues", "budgets", "locations", "members", "employees",
  "permissions", "reports", "assistant", "notifications", "settings", "subscription", "connect", "goals", "hr", "myhr", "contracts", "career", "recruitment", "tasks",
];

describe("configuration des modules", () => {
  it("contient tous les modules du cahier des charges", () => {
    expect(MODULES).toHaveLength(31);
    expect(MODULES.map((m) => m.slug).sort()).toEqual([...REQUIRED_SLUGS].sort());
  });

  it("n'a aucun slug en double et des slugs valides pour une URL", () => {
    const slugs = MODULES.map((m) => m.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+$/);
  });

  it("rattache chaque module à un groupe et à une phase connus", () => {
    const groups = MODULE_GROUPS.map((g) => g.key);
    for (const m of MODULES) {
      expect(groups).toContain(m.group);
      expect(Object.keys(PHASE_LABELS).map(Number)).toContain(m.phase);
      expect(m.features.length).toBeGreaterThan(0);
      expect(m.description.length).toBeGreaterThan(0);
    }
  });

  it("répartit tous les modules dans les groupes de navigation", () => {
    const total = MODULE_GROUPS.reduce((n, g) => n + modulesInGroup(g.key).length, 0);
    expect(total).toBe(MODULES.length);
    expect(MODULES.some((module) => module.slug === "permissions")).toBe(true);
    expect(modulesInGroup("entreprise").some((module) => module.slug === "permissions")).toBe(true);
  });

  it("exclut le tableau de bord des pages « en préparation »", () => {
    expect(PLACEHOLDER_MODULES).toHaveLength(30);
    expect(PLACEHOLDER_MODULES.some((m) => m.slug === "dashboard")).toBe(false);
  });

  it("sépare le droit de lecture du droit de gestion des permissions", () => {
    expect(moduleReadPermission("permissions")).toBe("permissions.read");
    expect(moduleReadPermission("sales")).toBe("sales.read");
    expect(moduleReadPermission("hr")).toBe("hr.read");
  });

  it("inclut les modules Carrière et Recrutement dans la navigation", () => {
    expect(getModuleBySlug("career")?.label).toBe("Carrière");
    expect(getModuleBySlug("recruitment")?.label).toBe("Recrutement");
  });

  it("retrouve un module par son slug", () => {
    expect(getModuleBySlug("sales")?.label).toBe("Ventes");
    expect(getModuleBySlug("inconnu")).toBeUndefined();
  });

  it("requireModule lève une erreur pour un slug inconnu", () => {
    expect(requireModule("sales").slug).toBe("sales");
    expect(() => requireModule("inconnu")).toThrow("Module inconnu");
  });

  it("protège chaque page de module par sa permission de lecture côté serveur", () => {
    for (const m of MODULES) {
      const page = path.join(process.cwd(), "src", "app", "(app)", m.slug, "page.tsx");
      const source = readFileSync(page, "utf8");
      expect(source, `route /${m.slug} sans contrôle de permission`).toContain(`requireModuleReadPermission("${m.slug}")`);
    }
  });

  it("a une vraie page pour chaque module de la navigation (aucun lien mort)", () => {
    for (const m of MODULES) {
      const page = path.join(process.cwd(), "src", "app", "(app)", m.slug, "page.tsx");
      expect(existsSync(page), `page manquante pour /${m.slug}`).toBe(true);
    }
  });
});

describe("isActivePath", () => {
  it("active le module exact et ses sous-pages", () => {
    expect(isActivePath("/sales", "/sales")).toBe(true);
    expect(isActivePath("/sales/new", "/sales")).toBe(true);
  });

  it("n'active pas un module au nom voisin", () => {
    expect(isActivePath("/sales-archive", "/sales")).toBe(false);
    expect(isActivePath("/stock", "/sales")).toBe(false);
  });
});
  it("inclut les modules Carrière et Recrutement dans la navigation", () => {
    expect(getModuleBySlug("career")?.label).toBe("Carrière");
    expect(getModuleBySlug("recruitment")?.label).toBe("Recrutement");
  });

