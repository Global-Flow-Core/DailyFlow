import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MODULES, MODULE_GROUPS } from "@/config/modules";

import { NavList } from "./nav-list";

vi.mock("next/navigation", () => ({ usePathname: () => "/stock" }));

describe("NavList", () => {
  it("affiche les modules de navigation, dont Établissements, sans le raccourci Permissions", () => {
    render(<NavList allowedModuleSlugs={MODULES.map((module) => module.slug).filter((slug) => slug !== "permissions")} />);
    const nav = screen.getByRole("navigation", { name: "Navigation principale" });
    expect(within(nav).getAllByRole("link")).toHaveLength(MODULES.length - 1);
    expect(within(nav).queryByRole("link", { name: /Permissions/ })).not.toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: /Établissements/ })).toHaveAttribute("href", "/locations");
    expect(within(nav).getByRole("link", { name: /DailyFlow Connect/ })).toHaveAttribute("href", "/connect");
  });

  it("affiche chaque groupe de navigation, dans l'ordre", () => {
    // Le groupe « Finances » porte le même nom que le module « Finances » : on cible les titres de groupe.
    const { container } = render(<NavList allowedModuleSlugs={MODULES.map((module) => module.slug).filter((slug) => slug !== "permissions")} />);
    const headings = Array.from(container.querySelectorAll("nav > div > p")).map((p) => p.textContent);
    expect(headings).toEqual(MODULE_GROUPS.map((g) => g.label));
  });

  it("marque uniquement le module courant comme page active", () => {
    render(<NavList allowedModuleSlugs={MODULES.map((module) => module.slug).filter((slug) => slug !== "permissions")} />);
    const current = screen.getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Stocks");
    expect(current[0]).toHaveAttribute("href", "/stock");
  });
});
