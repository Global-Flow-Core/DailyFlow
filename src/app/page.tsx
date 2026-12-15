import Link from "next/link";

export const instant = false;
import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default async function Home() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) redirect("/workspace");
  }
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[32rem] bg-[radial-gradient(ellipse_70%_100%_at_50%_0%,color-mix(in_oklch,var(--primary)_16%,transparent),transparent)]"
      />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Brand />
        <div className="flex items-center gap-2">
          <Badge variant="outline">Version de développement</Badge>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-6 pb-24 text-center">
        <Badge variant="info">Run your business. Master your flow.</Badge>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
          La gestion de votre entreprise, en un seul flux.
        </h1>
        <p className="max-w-xl text-lg text-muted-foreground">
          DailyFlow est en cours de construction : ventes, stocks, factures et finances pour les
          entreprises africaines.
        </p>
        <Button asChild size="lg">
          <Link href="/login">Se connecter</Link>
        </Button>
      </main>
    </div>
  );
}
