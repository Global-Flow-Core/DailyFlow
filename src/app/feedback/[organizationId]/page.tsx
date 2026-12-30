import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MessageSquareHeart, Star } from "lucide-react";

import { submitCustomerFeedback } from "@/app/actions/feedback";
import { createClient } from "@/lib/supabase/server";

type FeedbackPageProps = {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ success?: string; error?: string }>;
};

type PublicFeedbackForm = {
  organization_name: string;
  locations: { id: string; name: string }[];
};

export const instant = false;

export const metadata = {
  title: "Donner votre avis",
  robots: { index: false, follow: false },
};

export default async function PublicFeedbackPage({
  params,
  searchParams,
}: FeedbackPageProps) {
  await connection();
  const [{ organizationId }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(organizationId)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_feedback_form", {
    p_organization_id: organizationId,
  });
  if (error || !data) notFound();

  const form = data as PublicFeedbackForm;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-background to-background px-4 py-10">
      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <MessageSquareHeart className="size-7" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-primary">Votre expérience compte</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Donnez votre avis</h1>
          <p className="mt-2 text-muted-foreground">
            Votre retour aide {form.organization_name} à améliorer ses services.
          </p>
        </div>

        {query.success === "1" ? (
          <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-6 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
              <MessageSquareHeart className="size-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-lg font-semibold">Merci pour votre retour !</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Votre message a bien été transmis à {form.organization_name}.
            </p>
          </section>
        ) : (
          <section className="rounded-2xl border bg-card p-5 shadow-xl shadow-primary/5 sm:p-8">
            {query.error ? (
              <p role="alert" className="mb-5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                {query.error === "rate_limit"
                  ? "Trop de tentatives ont été effectuées depuis cette connexion. Réessayez dans 15 minutes."
                  : "Votre avis n'a pas pu être envoyé. Vérifiez les champs puis réessayez."}
              </p>
            ) : null}
            <form action={submitCustomerFeedback} className="space-y-5">
              <input type="hidden" name="organizationId" value={organizationId} />
              <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
                <label htmlFor="feedback-website">Ne pas remplir</label>
                <input id="feedback-website" name="website" tabIndex={-1} autoComplete="off" />
              </div>

              <div className="grid gap-2">
                <label htmlFor="customerName" className="text-sm font-medium">Votre nom *</label>
                <input id="customerName" name="customerName" required maxLength={120} autoComplete="name" className="h-11 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Votre nom" />
              </div>

              <div className="grid gap-2">
                <label htmlFor="customerEmail" className="text-sm font-medium">Votre e-mail (facultatif)</label>
                <input id="customerEmail" name="customerEmail" type="email" maxLength={254} autoComplete="email" className="h-11 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="vous@exemple.com" />
              </div>

              {form.locations.length > 0 ? (
                <div className="grid gap-2">
                  <label htmlFor="locationId" className="text-sm font-medium">Établissement concerné</label>
                  <select id="locationId" name="locationId" defaultValue="" className="h-11 rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="">Toute l&apos;entreprise / Non précisé</option>
                    {form.locations.map((location) => (
                      <option key={location.id} value={location.id}>{location.name}</option>
                    ))}
                  </select>
                </div>
              ) : null}

              <fieldset className="grid gap-3">
                <legend className="text-sm font-medium">Quelle note donnez-vous à votre expérience ? *</legend>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <label key={score} className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-sm transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary/10">
                      <input type="radio" name="rating" value={score} required className="sr-only" />
                      <Star className="size-4 text-amber-500" aria-hidden="true" />
                      {score}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid gap-2">
                <label htmlFor="feedbackType" className="text-sm font-medium">Type de retour *</label>
                <select id="feedbackType" name="feedbackType" required defaultValue="review" className="h-11 rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="review">Avis / témoignage</option>
                  <option value="suggestion">Suggestion d&apos;amélioration</option>
                  <option value="complaint">Réclamation</option>
                </select>
              </div>

              <div className="grid gap-2">
                <label htmlFor="message" className="text-sm font-medium">Votre message *</label>
                <textarea id="message" name="message" required minLength={10} maxLength={4000} rows={5} className="resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Racontez-nous votre expérience..." />
                <p className="text-xs text-muted-foreground">10 caractères minimum. Évitez de partager des informations sensibles.</p>
              </div>

              <button type="submit" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                Envoyer mon avis <MessageSquareHeart className="size-4" aria-hidden="true" />
              </button>
            </form>
          </section>
        )}

        <p className="text-center text-xs text-muted-foreground">
          Formulaire sécurisé par DailyFlow · <Link href="/" className="underline underline-offset-4">DailyFlow</Link>
        </p>
      </div>
    </main>
  );
}
