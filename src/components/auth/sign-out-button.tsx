"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    if (isSigningOut) return;

    setIsSigningOut(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut({ scope: "global" });

      if (error) {
        setErrorMessage("La déconnexion a échoué. Vérifiez votre connexion puis réessayez.");
        setIsSigningOut(false);
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setErrorMessage("Impossible de contacter le service de déconnexion. Réessayez.");
      setIsSigningOut(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={signOut}
        disabled={isSigningOut}
        aria-label="Se déconnecter"
      >
        <LogOut aria-hidden="true" />
        <span className="hidden sm:inline">
          {isSigningOut ? "Déconnexion…" : "Déconnexion"}
        </span>
      </Button>
      {errorMessage ? (
        <p role="alert" className="max-w-56 text-right text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
