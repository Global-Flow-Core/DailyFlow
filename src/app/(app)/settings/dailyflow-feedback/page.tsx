import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Lightbulb, MessageSquareHeart } from "lucide-react";
import { submitDailyFlowFeedback } from "@/app/actions/dailyflow-feedback";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Donner mon avis sur DailyFlow" };
type PageProps = { searchParams: Promise<{ success?: string; error?: string }> };
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring";

export default async function DailyFlowFeedbackPage({ searchParams }: PageProps) {
  const [context, params] = await Promise.all([getActiveBusinessContext(), searchParams]);
  const role = await getUserOrganizationRole(context.supabase, context.activeOrganization.id, context.user.id);
  if (role !== "owner" && role !== "admin") {
    return <div className="space-y-5"><PageHeader title="Votre avis sur DailyFlow" description="Aidez-nous à améliorer la plateforme." /><Card><CardContent className="p-5 text-sm text-muted-foreground">Cette rubrique est réservée au propriétaire et aux administrateurs de l’entreprise.</CardContent></Card></div>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Votre avis sur DailyFlow" description="Partagez votre expérience, les difficultés rencontrées et les fonctionnalités que vous aimeriez voir évoluer." actions={<Button variant="outline" asChild><Link href="/settings"><ArrowLeft className="size-4" /> Retour aux paramètres</Link></Button>} />
      {params.success === "sent" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Merci ! Votre avis est enregistré et la notification e-mail a été envoyée à l’équipe DailyFlow.</p> : null}
      {params.success === "saved" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Merci ! Votre avis est enregistré. La notification e-mail reste à configurer.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{params.error === "forbidden" ? "Vous n’avez pas l’autorisation d’envoyer un avis." : params.error === "invalid" ? "Vérifiez la catégorie, la note et le message (10 à 5 000 caractères)." : "Votre avis n’a pas pu être enregistré. Réessayez."}</p> : null}
      <Card className="df-card">
        <CardHeader><div className="flex items-center gap-2"><MessageSquareHeart className="size-5 text-primary" aria-hidden="true" /><CardTitle className="text-base">Faire un retour à l’équipe DailyFlow</CardTitle></div><CardDescription>Votre message sera transmis à l’équipe produit Global Flow Core IX. Il ne sera pas publié auprès de vos clients.</CardDescription></CardHeader>
        <CardContent>
          <form action={submitDailyFlowFeedback} className="space-y-5">
            <div className="grid gap-2"><label htmlFor="category" className="text-sm font-medium">Sujet de votre avis</label><select id="category" name="category" className={inputClass} defaultValue="suggestion" required><option value="suggestion">Suggestion d’amélioration</option><option value="bug">Problème ou bug</option><option value="experience">Mon expérience générale</option><option value="feature">Nouvelle fonctionnalité souhaitée</option><option value="other">Autre</option></select></div>
            <fieldset className="space-y-2"><legend className="text-sm font-medium">Votre note sur DailyFlow</legend><div className="flex flex-wrap gap-3">{[1,2,3,4,5].map(value => <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"><input type="radio" name="rating" value={value} defaultChecked={value === 5} required className="accent-primary" />{value}/5</label>)}</div></fieldset>
            <div className="grid gap-2"><label htmlFor="message" className="text-sm font-medium">Votre avis et vos propositions *</label><textarea id="message" name="message" minLength={10} maxLength={5000} rows={7} required placeholder="Qu’est-ce qui fonctionne bien ? Qu’est-ce qui vous gêne ? Quelle amélioration vous serait utile ?" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring" /><p className="text-xs text-muted-foreground">10 à 5 000 caractères. N’incluez pas de mot de passe ni d’information confidentielle.</p></div>
            <div className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground"><Lightbulb className="mr-2 inline size-4 text-primary" aria-hidden="true" />Entreprise : <strong className="text-foreground">{context.activeOrganization.name}</strong>. Votre compte sera joint à l’avis.</div>
            <Button type="submit"><MessageSquareHeart className="size-4" /> Envoyer mon avis à DailyFlow</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
