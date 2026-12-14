"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { acceptEmployeeInvitation } from "@/app/actions/member-access";
import { createClient } from "@/lib/supabase/client";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

type Status = "checking" | "login" | "accepting" | "success" | "invalid" | "error";

export function AcceptInvitation() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    let active = true;
    async function run() {
      const token = window.location.hash.slice(1);
      if (!/^[a-f0-9]{64}$/i.test(token)) {
        if (active) setStatus("invalid");
        return;
      }
      const supabase = createClient();
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) {
        if (active) setStatus("login");
        return;
      }
      if (active) setStatus("accepting");
      const result = await acceptEmployeeInvitation(token);
      if (!active) return;
      if (result.ok) {
        window.history.replaceState(null, "", window.location.pathname);
        setStatus("success");
        router.refresh();
      } else {
        setStatus(result.error === "invalid" || result.error === "forbidden" ? "invalid" : "error");
      }
    }
    void run();
    return () => { active = false; };
  }, [router]);

  const copy: Record<Status, { title: string; description: string }> = {
    checking: { title: "Vérification de votre invitation", description: "Nous vérifions votre session et le lien sécurisé." },
    login: { title: "Connectez-vous pour continuer", description: "Connectez-vous avec l'adresse e-mail ou le numéro de téléphone auquel l'invitation a été envoyée, puis ouvrez à nouveau le lien." },
    accepting: { title: "Activation de votre accès", description: "Votre compte est en cours de rattachement à l'entreprise et aux établissements autorisés." },
    success: { title: "Invitation acceptée", description: "Votre accès est activé. Vous pouvez maintenant ouvrir votre espace DailyFlow." },
    invalid: { title: "Invitation invalide ou expirée", description: "Ce lien a déjà été utilisé, a été révoqué, a expiré ou ne correspond pas à l'adresse e-mail ou au numéro vérifié du compte connecté." },
    error: { title: "Impossible de traiter l'invitation", description: "Une erreur technique est survenue. Demandez à votre employeur de vérifier l'invitation." },
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-lg space-y-6 rounded-2xl border bg-card p-6 text-center shadow-xl shadow-primary/5 sm:p-8">
        <div className="flex justify-center"><Brand /></div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{copy[status].title}</h1>
          <p className="text-sm leading-6 text-muted-foreground">{copy[status].description}</p>
        </div>
        {status === "login" ? <Button asChild className="w-full"><Link href="/login">Se connecter</Link></Button> : null}
        {status === "success" ? <Button asChild className="w-full"><Link href="/dashboard">Accéder à DailyFlow</Link></Button> : null}
        {status === "invalid" || status === "error" ? <Button asChild variant="outline" className="w-full"><Link href="/login">Retour à la connexion</Link></Button> : null}
      </section>
    </main>
  );
}
