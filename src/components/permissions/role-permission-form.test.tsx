import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RolePermissionForm } from "./role-permission-form";

vi.mock("@/app/actions/permissions", () => ({
  saveOrganizationRolePermissions: vi.fn(),
}));

const permissions = [
  { id: "11111111-1111-4111-8111-111111111111", code: "sales.read", name: "Consulter les ventes", description: "Voir les ventes" },
  { id: "22222222-2222-4222-8222-222222222222", code: "sales.create", name: "Créer une vente", description: "Enregistrer une vente" },
  { id: "33333333-3333-4333-8333-333333333333", code: "finances.read", name: "Consulter les finances", description: "Données financières confidentielles" },
];

describe("RolePermissionForm", () => {
  it("filtre les droits par recherche sans perdre les droits déjà sélectionnés", () => {
    render(
      <RolePermissionForm
        roleId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        roleName="Employé"
        permissions={permissions}
        selectedPermissionIds={[permissions[2].id]}
        isCustomized={false}
      />,
    );

    fireEvent.change(screen.getByRole("searchbox", { name: "Rechercher un droit" }), {
      target: { value: "ventes" },
    });

    expect(screen.getByText("Consulter les ventes")).toBeInTheDocument();
    expect(screen.queryByText("Consulter les finances")).not.toBeInTheDocument();

    const salesCheckbox = screen.getByRole("checkbox", { name: /Consulter les ventes/ });
    fireEvent.click(salesCheckbox);

    const form = screen.getByRole("button", { name: "Enregistrer les droits" }).closest("form");
    expect(form).not.toBeNull();
    const submittedIds = Array.from(form!.querySelectorAll<HTMLInputElement>('input[name="permissionIds"]'))
      .map((input) => input.value);
    expect(submittedIds).toEqual(expect.arrayContaining([permissions[0].id, permissions[2].id]));
  });

  it("sélectionne uniquement les droits visibles dans le filtre actif", () => {
    render(
      <RolePermissionForm
        roleId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        roleName="Manager"
        permissions={permissions}
        selectedPermissionIds={[]}
        isCustomized
      />,
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Catégorie" }), {
      target: { value: "Commerce" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sélectionner cette liste" }));

    const form = screen.getByRole("button", { name: "Enregistrer les droits" }).closest("form");
    const submittedIds = Array.from(form!.querySelectorAll<HTMLInputElement>('input[name="permissionIds"]'))
      .map((input) => input.value);
    expect(submittedIds).toHaveLength(2);
    expect(submittedIds).not.toContain(permissions[2].id);
  });
});
