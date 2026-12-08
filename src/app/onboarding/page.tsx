import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { OrganizationOnboardingForm } from "@/components/organizations/onboarding-form";
import { Brand } from "@/components/brand";
import { getUserOrganizations } from "@/lib/organizations";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Créer votre entreprise" };
export const instant = false;

async function OnboardingContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const organizations = await getUserOrganizations(supabase, user.id);
  if (organizations.length > 0) {
    redirect("/dashboard");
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
