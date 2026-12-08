import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { OrganizationOnboardingForm } from "./onboarding-form";

const { createClientMock, rpcMock, replaceMock, refreshMock } = vi.hoisted(
  () => ({
    createClientMock: vi.fn(),
    rpcMock: vi.fn(),
    replaceMock: vi.fn(),
    refreshMock: vi.fn(),
  }),
);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, refresh: refreshMock }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: createClientMock,
}));

describe("OrganizationOnboardingForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createClientMock.mockReturnValue({ rpc: rpcMock });
    rpcMock.mockResolvedValue({ data: [{ organization_id: "org-id" }], error: null });
  });

  it("préremplit le pays et la devise avec la Côte d'Ivoire", () => {
    render(<OrganizationOnboardingForm />);

    expect(screen.getByLabelText("Pays *")).toHaveValue("CI");
    expect(screen.getByLabelText("Devise principale *")).toHaveValue("XOF");
    expect(screen.getByLabelText("Fuseau horaire *")).toHaveValue("Africa/Abidjan");
    expect(screen.getByLabelText("Code *")).toHaveValue("HQ");
  });

  it("adapte la devise et le fuseau horaire au pays choisi", () => {
    render(<OrganizationOnboardingForm />);

    fireEvent.change(screen.getByLabelText("Pays *"), {
      target: { value: "GH" },
    });

    expect(screen.getByLabelText("Devise principale *")).toHaveValue("GHS");
    expect(screen.getByLabelText("Fuseau horaire *")).toHaveValue("Africa/Accra");
  });

  it("appelle la fonction atomique puis ouvre le tableau de bord", async () => {
    render(<OrganizationOnboardingForm />);

    fireEvent.change(screen.getByLabelText("Nom de l'entreprise *"), {
      target: { value: "Groupe Horizon" },
    });
    fireEvent.change(screen.getByLabelText("Ville"), {
      target: { value: "Abidjan" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Créer mon espace DailyFlow" }).closest("form")!);

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        "create_organization_with_location",
        expect.objectContaining({
          p_organization_name: "Groupe Horizon",
          p_country_code: "CI",
          p_base_currency: "XOF",
          p_location_name: "Siège principal",
          p_location_code: "HQ",
          p_city: "Abidjan",
        }),
      );
      expect(replaceMock).toHaveBeenCalledWith("/dashboard");
      expect(refreshMock).toHaveBeenCalled();
    });
  });
});
