import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BusinessContextCard } from "./business-context-card";

const organization = {
  id: "org-1",
  name: "Groupe Horizon",
  slug: "groupe-horizon",
  country_code: "CI",
  base_currency: "XOF",
  timezone: "Africa/Abidjan",
};

const locations = [
  { id: "loc-1", name: "Siège principal", code: "HQ", is_primary: true },
  { id: "loc-2", name: "Agence Cocody", code: "COCODY", is_primary: false },
];

describe("BusinessContextCard", () => {
  it("affiche les informations réelles de l'entreprise et les sites accessibles", () => {
    render(
      <BusinessContextCard
        organization={organization}
        locations={locations}
        activeLocationId="loc-2"
      />,
    );

    expect(screen.getByText("Groupe Horizon")).toBeInTheDocument();
    expect(screen.getByText("Côte d’Ivoire")).toBeInTheDocument();
    expect(screen.getByText("XOF")).toBeInTheDocument();
    expect(screen.getByText("Africa/Abidjan")).toBeInTheDocument();
    expect(screen.getByText("Agence Cocody")).toBeInTheDocument();
    expect(screen.getByText("Siège principal")).toBeInTheDocument();
    expect(screen.getByText("Actif : Agence Cocody")).toBeInTheDocument();
  });

  it("n'invente pas d'établissement lorsque le compte n'en a aucun d'accessible", () => {
    render(
      <BusinessContextCard
        organization={organization}
        locations={[]}
        activeLocationId={null}
      />,
    );

    expect(screen.getByText("0 site(s) selon vos autorisations")).toBeInTheDocument();
    expect(
      screen.getByText("Aucun établissement n'est actuellement accessible avec votre compte."),
    ).toBeInTheDocument();
  });
});
