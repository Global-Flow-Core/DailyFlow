import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { OrganizationOnboardingForm } from "@/components/organizations/onboarding-form";
import { Brand } from "@/components/brand";
import { getUserOrganizations } from "@/lib/organizations";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Créer votre entreprise" };

async function OnboardingContent() {
  // Wait for a real request before initializing the authenticated Supabase client.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const organizations = await getUserOrganizations(supabase, user.id);
  if (organizations.length > 0) {
    redirect("/workspace");
  }

  if (user.user_metadata?.account_type === "employee") {
    return (
      <main className="min-h-screen bg-background px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-xl space-y-8">
          <div className="flex justify-center"><Brand /></div>
          <div className="rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
            <p className="text-sm font-medium text-primary">Compte employé</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">En attente de votre invitation</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Votre compte DailyFlow est prêt, mais il n&apos;est pas encore rattaché à une entreprise.
              Demandez à votre employeur de vous inviter avec cette adresse e-mail : <strong className="text-foreground">{user.email}</strong>.
              Vous pourrez ensuite accéder uniquement aux établissements et aux fonctions autorisés par votre rôle.
            </p>
            <a href="/login" className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground">
              Retour à la connexion
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="flex justify-center"><Brand /></div>
        <div className="space-y-2 text-center">
          <p className="text-sm font-medium text-primary">Bienvenue sur DailyFlow</p>
          <h1 className="text-3xl font-semibold tracking-tight">Configurons votre entreprise</h1>
          <p className="text-sm leading-6 text-muted-foreground">
            Créez votre espace de gestion et son premier établissement. Vous pourrez ensuite inviter votre équipe et ajouter d&apos;autres sites.
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
          <OrganizationOnboardingForm />
        </div>
      </div>
    </main>
  );
}

function OnboardingLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="h-2 w-32 animate-pulse rounded-full bg-primary/20" />
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingLoading />}>
      <OnboardingContent />
    </Suspense>
  );
}
