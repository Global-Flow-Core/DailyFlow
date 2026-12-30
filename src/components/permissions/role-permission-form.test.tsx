import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RolePermissionForm } from "./role-permission-form";

vi.mock("@/app/actions/permissions", () => ({
  saveOrganizationRolePermissions: vi.fn(),
}));

const permissions = [
  { id: "11111111-1111-4111-8111-111111111111", code: "sales.read", name: "Consulter les ventes", description: "Voir les ventes" },
  { id: "22222222-2222-4222-8222-222222222222", code: "sales.create", name: "Créer une vente", description: "Enregistrer une vente" },
  { id: "33333333-3333-4333-8333-333333333333", code: "finances.read", name: "Consulter les finances", description: "Données financières confidentielles" },
  { id: "44444444-4444-4444-8444-444444444444", code: "finance.read", name: "Consulter les finances", description: "Ancien identifiant de permission" },
  { id: "55555555-5555-4555-8555-555555555555", code: "settings.read", name: "Accéder aux paramètres", description: "Espace personnel" },
  { id: "66666666-6666-4666-8666-666666666666", code: "career.read", name: "Accéder à Carrière", description: "Espace personnel employé" },
];

describe("RolePermissionForm", () => {
  it("filtre les droits par recherche sans perdre les droits déjà sélectionnés", () => {
    render(
      <RolePermissionForm
        roleId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        roleName="Employé"
        roleCode="employee"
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

    fireEvent.click(screen.getByRole("checkbox", { name: /Consulter les ventes/ }));

    const form = screen.getByRole("button", { name: "Enregistrer les droits" }).closest("form");
    expect(form).not.toBeNull();
    const submittedIds = Array.from(form!.querySelectorAll<HTMLInputElement>('input[name="permissionIds"]'))
      .map((input) => input.value);
    expect(submittedIds).toEqual(expect.arrayContaining([permissions[0].id, permissions[2].id]));
  });


  it("regroupe l'ancien et le nouveau code de lecture financière sur un seul droit", () => {
    render(
      <RolePermissionForm
        roleId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        roleName="Manager"
        permissions={permissions}
        selectedPermissionIds={[permissions[3].id]}
        isCustomized
      />,
    );

    expect(screen.getAllByText("Consulter les finances")).toHaveLength(1);
    const form = screen.getByRole("button", { name: "Enregistrer les droits" }).closest("form");
    const submittedIds = Array.from(form!.querySelectorAll<HTMLInputElement>('input[name="permissionIds"]'))
      .map((input) => input.value);
    expect(submittedIds).toContain(permissions[2].id);
    expect(submittedIds).not.toContain(permissions[3].id);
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
  it("présente les espaces personnels comme toujours accessibles et non modifiables", () => {
    render(
      <RolePermissionForm
        roleId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        roleName="Employé"
        roleCode="employee"
        permissions={permissions}
        selectedPermissionIds={[]}
        isCustomized
      />,
    );

    const settings = screen.getByRole("checkbox", { name: /Accéder aux paramètres/ });
    const career = screen.getByRole("checkbox", { name: /Accéder à Carrière/ });
    expect(settings).toBeDisabled();
    expect(career).toBeDisabled();
    expect(screen.getAllByText("Toujours accessible")).toHaveLength(2);
  });

  it("réserve Carrière aux comptes employé dans les autres rôles", () => {
    render(
      <RolePermissionForm
        roleId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        roleName="Manager"
        roleCode="manager"
        permissions={permissions}
        selectedPermissionIds={[]}
        isCustomized
      />,
    );

    expect(screen.getByRole("checkbox", { name: /Accéder à Carrière/ })).toBeDisabled();
    expect(screen.getByText("Réservé aux employés")).toBeInTheDocument();
  });

});
