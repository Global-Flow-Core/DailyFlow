import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AuthForm } from "./auth-form";

const { createClientMock, replaceMock, refreshMock, signInMock, signInWithOtpMock } = vi.hoisted(
  () => ({
    createClientMock: vi.fn(),
    replaceMock: vi.fn(),
    refreshMock: vi.fn(),
    signInMock: vi.fn(),
    signInWithOtpMock: vi.fn(),
  }),
);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, refresh: refreshMock }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: createClientMock,
}));

describe("AuthForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createClientMock.mockReturnValue({
      auth: { signInWithPassword: signInMock, signInWithOtp: signInWithOtpMock },
    });
    signInMock.mockResolvedValue({ error: null });
    signInWithOtpMock.mockResolvedValue({ error: null });
  });

  it("affiche les champs de connexion", () => {
    render(<AuthForm mode="login" />);

    expect(
      screen.getByRole("heading", { name: "Bon retour parmi nous" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toBeRequired();
    expect(screen.getByLabelText("Mot de passe")).toBeRequired();
    expect(
      screen.getByRole("link", { name: "Mot de passe oublié ?" }),
    ).toHaveAttribute("href", "/forgot-password");
  });

  it("affiche le champ nom lors de l'inscription", () => {
    render(<AuthForm mode="signup" />);

    expect(screen.getByLabelText("Nom complet")).toBeRequired();
    expect(screen.getByRole("radio", { name: /Employeur/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Employé/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toBeRequired();
    expect(
      screen.getByRole("button", { name: "Créer mon compte" }),
    ).toBeInTheDocument();
  });

  it("redirige vers l’espace de travail après une connexion valide", async () => {
    render(<AuthForm mode="login" />);

    fireEvent.change(screen.getByLabelText("Adresse e-mail"), {
      target: { value: "client@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "un-mot-de-passe-solide" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    await waitFor(() => {
      expect(signInMock).toHaveBeenCalledWith({
        email: "client@example.com",
        password: "un-mot-de-passe-solide",
      });
      expect(replaceMock).toHaveBeenCalledWith("/workspace");
      expect(refreshMock).toHaveBeenCalled();
    });
  });
  it("affiche un message lisible lorsque le fournisseur SMS n'est pas configuré", async () => {
    signInWithOtpMock.mockResolvedValue({
      error: new Error("SMS provider is not configured"),
    });
    render(<AuthForm mode="login" />);

    fireEvent.click(screen.getByRole("button", { name: "Téléphone" }));
    fireEvent.change(screen.getByLabelText("Numéro de téléphone"), {
      target: { value: "+2250700000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Recevoir un code SMS" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "L'envoi des SMS n'est pas encore configuré",
      );
      expect(screen.getByRole("alert")).not.toHaveTextContent("&apos;");
    });
  });

});
