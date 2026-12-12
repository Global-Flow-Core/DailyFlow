import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PHASE_LABELS, PLACEHOLDER_MODULES, getModuleBySlug } from "@/config/modules";

import { ModulePlaceholder } from "./module-placeholder";

describe("ModulePlaceholder", () => {
  const sales = getModuleBySlug("sales")!;

  it("affiche le titre, la phase et les fonctionnalités prévues", () => {
    render(<ModulePlaceholder module={sales} />);
    expect(screen.getByRole("heading", { level: 1, name: "Ventes" })).toBeInTheDocument();
    expect(screen.getAllByText(PHASE_LABELS[sales.phase]).length).toBeGreaterThan(0);
    for (const feature of sales.features) expect(screen.getByText(feature)).toBeInTheDocument();
  });

  it("n'affiche aucune donnée chiffrée ni montant fictif", () => {
    for (const mod of PLACEHOLDER_MODULES) {
      const { container, unmount } = render(<ModulePlaceholder module={mod} />);
      if (mod.slug !== "subscription") {
        expect(container.textContent).not.toMatch(/\d\s?(F\s?CFA|FCFA|XOF|€|\$)/i);
      }
      expect(container.textContent).toContain("Aucune donnée");
      unmount();
    }
  });
});
