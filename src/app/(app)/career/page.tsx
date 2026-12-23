import type { Metadata } from "next";
import { BriefcaseBusiness, MessageSquareText, Star } from "lucide-react";

import { revokeCareerProfileShare, shareCareerProfile, submitCareerReviewDispute } from "@/app/actions/career";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Carrière" };

const employmentLabels: Record<string, string> = {
  permanent: "CDI", fixed_term: "CDD", temporary: "Temporaire", intern: "Stagiaire", contractor: "Prestataire",
};
const disputeLabels: Record<string, string> = { open: "En attente de réponse", responded: "Réponse reçue", resolved: "Clôturée" };

type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };

export default async function CareerPage({ searchParams }: PageProps) {
  const params = searchParams ? await searchParams : {};
  await requireModuleReadPermission("career");
  const context = await getActiveBusinessContext();
  const [historyResult, reviewsResult, disputesResult, ownEmployeesResult, sharesResult] = await Promise.all([
    context.supabase.from("employee_career_history")
      .select("id,organization_id,organization_name,employee_id,employee_user_id,employee_display_name,location_name,job_title,department,employment_type,start_date,end_date,summary,created_at")
      .eq("employee_user_id", context.user.id).order("start_date", { ascending: false }).limit(200),
    context.supabase.from("employee_reviews")
      .select("id,organization_id,employee_id,period_start,period_end,overall_rating,strengths,improvement_areas,manager_comments,created_at")
      .order("period_end", { ascending: false }).limit(200),
    context.supabase.from("employee_review_disputes")
      .select("id,organization_id,review_id,employee_user_id,message,status,response,created_at,responded_at")
      .eq("employee_user_id", context.user.id).order("created_at", { ascending: false }).limit(100),
    context.supabase.from("employees")
      .select("id,organization_id").eq("user_id", context.user.id),
    context.supabase.from("employee_career_shares")
      .select("id,target_organization_id,granted_at,expires_at,revoked_at")
      .eq("employee_user_id", context.user.id).order("granted_at", { ascending: false }),
  ]);

  if (historyResult.error || reviewsResult.error || disputesResult.error || ownEmployeesResult.error || sharesResult.error) {
    throw new Error("Impossible de charger le parcours professionnel.");
  }

  const history = historyResult.data ?? [];
  const reviews = reviewsResult.data ?? [];
  const disputes = disputesResult.data ?? [];
  const shares = sharesResult.data ?? [];
  const organizationById = new Map(context.organizations.map((organization) => [organization.id, organization]));
  const shareableOrganizations = context.organizations.filter((organization) => organization.id !== context.activeOrganization.id);
  const canShareCareerProfile = (ownEmployeesResult.data ?? []).length > 0;
  const ownReviewKeys = new Set((ownEmployeesResult.data ?? []).map((employee) => employee.organization_id + ":" + employee.id));
  const historyByEmployee = new Map(history.map((item) => [item.organization_id + ":" + item.employee_id, item]));
  const ownHistory = history.filter((item) => item.employee_user_id === context.user.id);
  const ownReviews = reviews.filter((review) => ownReviewKeys.has(review.organization_id + ":" + review.employee_id));
  const ownDisputes = disputes.filter((dispute) => dispute.employee_user_id === context.user.id);

  return (
    <div className="space-y-6">
      <PageHeader title="Carrière" description="Votre espace personnel pour consulter votre parcours professionnel et vos évaluations." badge={<Badge variant="info">Espace personnel</Badge>} />
      {params.success ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">{({ history: "Expérience ajoutée à votre parcours.", shared: "Partage du profil autorisé.", revoked: "Accès au profil retiré.", disputed: "Votre réponse a été envoyée.", response: "Réponse à la contestation enregistrée." } as Record<string, string>)[params.success] ?? "Modification enregistrée."}</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{({ forbidden: "Votre rôle ne permet pas cette opération.", invalid: "Les informations saisies ne sont pas valides.", history: "Impossible d'ajouter cette expérience.", share: "Impossible d'autoriser ce partage.", revoke: "Impossible de retirer cet accès.", dispute: "Impossible d'envoyer votre réponse.", response: "Impossible d'enregistrer la réponse." } as Record<string, string>)[params.error] ?? "Une erreur est survenue."}</p> : null}

      <Card>
        <CardHeader><CardTitle>Contrôler le partage de mon profil</CardTitle><CardDescription>Vous choisissez les entreprises qui peuvent consulter votre parcours, pour une durée limitée. Vous pouvez retirer votre autorisation à tout moment.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {canShareCareerProfile && shareableOrganizations.length > 0 ? <form action={shareCareerProfile} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <label className="grid gap-1 text-xs font-medium">Entreprise destinataire
              <select name="target_organization_id" required defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                <option value="" disabled>Choisir une entreprise</option>
                {shareableOrganizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium">Durée
              <select name="expires_in_days" defaultValue="90" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                <option value="30">30 jours</option><option value="90">90 jours</option><option value="180">180 jours</option>
              </select>
            </label>
            <Button type="submit">Autoriser le partage</Button>
          </form> : <p className="text-sm text-muted-foreground">{canShareCareerProfile ? "Aucune autre entreprise associée à votre compte n'est disponible comme destinataire." : "Associez d&apos;abord votre compte à une fiche employé pour partager votre parcours."}</p>}
          {shares.length === 0 ? <p className="text-sm text-muted-foreground">Aucun partage actif ou passé.</p> : shares.map((share) => {
            const organization = organizationById.get(share.target_organization_id);
            const expired = Date.parse(share.expires_at) <= Date.now();
            const active = !share.revoked_at && !expired;
            const statusLabel = share.revoked_at ? "Accès révoqué" : expired ? "Autorisation expirée" : "Autorisation active";
            return <div key={share.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div><p className="text-sm font-medium">{organization?.name ?? "Entreprise destinataire"}</p><p className="text-xs text-muted-foreground">Autorisé le {new Date(share.granted_at).toLocaleDateString("fr-FR")} · Expire le {new Date(share.expires_at).toLocaleDateString("fr-FR")}</p></div>
              <div className="flex items-center gap-2"><Badge variant={active ? "success" : "outline"}>{statusLabel}</Badge>
                {active ? <form action={revokeCareerProfileShare}><input type="hidden" name="target_organization_id" value={share.target_organization_id} /><Button type="submit" size="sm" variant="outline">Retirer l&apos;accès</Button></form> : null}
              </div>
            </div>;
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><BriefcaseBusiness className="size-5" /> Mon historique professionnel</CardTitle><CardDescription>Les expériences enregistrées par les employeurs auprès desquels vous avez travaillé.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {ownHistory.length === 0 ? <p className="text-sm text-muted-foreground">Aucune expérience vérifiée n&apos;est encore associée à votre compte.</p> :
            ownHistory.map((item) => <div key={item.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{item.employee_display_name} — {item.job_title}</p><p className="text-sm text-muted-foreground">{item.organization_name} · {item.location_name}</p></div><Badge variant="outline">{employmentLabels[item.employment_type] ?? item.employment_type}</Badge></div>
              <p className="mt-2 text-xs text-muted-foreground">{item.start_date} → {item.end_date ?? "En cours"}{item.department ? " · " + item.department : ""}</p>
              {item.summary ? <p className="mt-2 whitespace-pre-wrap text-sm">{item.summary}</p> : null}
              <p className="mt-2 text-xs text-muted-foreground">Expérience enregistrée par un employeur DailyFlow.</p>
            </div>)}
        </CardContent>
      </Card>


      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Star className="size-5" /> Évaluations professionnelles</CardTitle><CardDescription>Consultez vos évaluations professionnelles et conservez votre droit de réponse.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {ownReviews.length === 0 ? <p className="text-sm text-muted-foreground">Aucune évaluation disponible.</p> : null}
          {ownReviews.map((review) => <div key={review.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-medium">{historyByEmployee.get(review.organization_id + ":" + review.employee_id)?.organization_name ?? "Évaluation professionnelle"}</p><p className="text-xs text-muted-foreground">{review.period_start} → {review.period_end}</p></div><Badge variant="secondary">{review.overall_rating}/5</Badge></div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2"><div><p className="text-xs font-semibold text-muted-foreground">Points forts</p><p className="mt-1 whitespace-pre-wrap text-sm">{review.strengths}</p></div><div><p className="text-xs font-semibold text-muted-foreground">Axes d&apos;amélioration</p><p className="mt-1 whitespace-pre-wrap text-sm">{review.improvement_areas}</p></div></div>
            {review.manager_comments ? <p className="mt-3 text-sm">{review.manager_comments}</p> : null}
            {!ownDisputes.some((dispute) => dispute.review_id === review.id && dispute.status !== "resolved") ? <form action={submitCareerReviewDispute} className="mt-3 space-y-2"><input type="hidden" name="review_id" value={review.id} /><label className="grid gap-1 text-xs font-medium">Contester ou commenter cette évaluation<textarea name="message" required minLength={10} maxLength={3000} rows={2} className="rounded-md border border-input bg-card p-3 text-sm" placeholder="Expliquez votre désaccord ou apportez votre réponse." /></label><Button type="submit" size="sm" variant="outline">Envoyer ma réponse</Button></form> : null}
          </div>)}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquareText className="size-5" /> Droit de réponse et contestations</CardTitle><CardDescription>Une évaluation peut être contestée. La réponse de l&apos;employeur et le statut restent visibles dans l&apos;historique partagé.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {disputes.length === 0 ? <p className="text-sm text-muted-foreground">Aucune contestation enregistrée.</p> :
            disputes.map((dispute) => <div key={dispute.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{dispute.employee_user_id === context.user.id ? "Ma contestation" : "Contestation d'un collaborateur"}</p><Badge variant={dispute.status === "resolved" ? "success" : "outline"}>{disputeLabels[dispute.status] ?? dispute.status}</Badge></div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{dispute.message}</p>
              {dispute.response ? <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">{dispute.response}</p> : null}
            </div>)}
        </CardContent>
      </Card>
    </div>
  );
}
