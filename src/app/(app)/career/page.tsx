import type { Metadata } from "next";
import { BriefcaseBusiness, LockKeyhole, MessageSquareText, Share2, Star } from "lucide-react";

import { respondCareerReviewDispute, revokeCareerProfileShare, shareCareerProfile, submitCareerReviewDispute } from "@/app/actions/career";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Carrière" };

const employmentLabels: Record<string, string> = {
  permanent: "CDI", fixed_term: "CDD", temporary: "Temporaire", intern: "Stagiaire", contractor: "Prestataire",
};
const disputeLabels: Record<string, string> = { open: "En attente de réponse", responded: "Réponse reçue", resolved: "Clôturée" };

export default async function CareerPage() {
  await requireModuleReadPermission("career");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canManageCareer = permissions.has("career.manage");
  const canReadShared = permissions.has("career.employer.read");

  const [historyResult, reviewsResult, sharesResult, disputesResult, ownEmployeesResult] = await Promise.all([
    context.supabase.from("employee_career_history")
      .select("id,organization_id,organization_name,employee_id,employee_user_id,employee_display_name,location_name,job_title,department,employment_type,start_date,end_date,summary,created_at")
      .order("start_date", { ascending: false }).limit(200),
    context.supabase.from("employee_reviews")
      .select("id,organization_id,employee_id,period_start,period_end,overall_rating,strengths,improvement_areas,manager_comments,created_at")
      .order("period_end", { ascending: false }).limit(200),
    context.supabase.from("employee_career_shares")
      .select("id,employee_user_id,target_organization_id,granted_at,expires_at,revoked_at")
      .order("granted_at", { ascending: false }),
    context.supabase.from("employee_review_disputes")
      .select("id,organization_id,review_id,employee_user_id,message,status,response,created_at,responded_at")
      .order("created_at", { ascending: false }).limit(100),
    context.supabase.from("employees")
      .select("id,organization_id").eq("user_id", context.user.id),
  ]);

  if (historyResult.error || reviewsResult.error || sharesResult.error || disputesResult.error || ownEmployeesResult.error) {
    throw new Error("Impossible de charger le parcours professionnel.");
  }

  const history = historyResult.data ?? [];
  const reviews = reviewsResult.data ?? [];
  const shares = sharesResult.data ?? [];
  const disputes = disputesResult.data ?? [];
  const ownReviewKeys = new Set((ownEmployeesResult.data ?? []).map((employee) => employee.organization_id + ":" + employee.id));
  const historyByEmployee = new Map(history.map((item) => [item.organization_id + ":" + item.employee_id, item]));
  const ownHistory = history.filter((item) => item.employee_user_id === context.user.id);
  const sharedHistory = history.filter((item) => item.employee_user_id !== context.user.id && item.organization_id !== context.activeOrganization.id);
  const ownReviews = reviews.filter((review) => ownReviewKeys.has(review.organization_id + ":" + review.employee_id));
  const sharedReviews = reviews.filter((review) => !ownReviewKeys.has(review.organization_id + ":" + review.employee_id) && review.organization_id !== context.activeOrganization.id);
  const ownDisputes = disputes.filter((dispute) => dispute.employee_user_id === context.user.id);
  const organizationById = new Map(context.organizations.map((organization) => [organization.id, organization.name]));

  return (
    <div className="space-y-6">
      <PageHeader title="Carrière" description="Un parcours professionnel vérifié, partagé uniquement avec les entreprises que vous autorisez." badge={<Badge variant="info">DailyFlow Talent</Badge>} />
      {canReadShared ? <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">Les profils affichés ci-dessous ont été partagés avec votre entreprise par les employés concernés. Leur accès expire automatiquement et peut être révoqué par l&apos;employé.</p> : null}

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
        <CardHeader><CardTitle className="flex items-center gap-2"><Share2 className="size-5" /> Autoriser une entreprise à consulter mon parcours</CardTitle><CardDescription>Vous choisissez l&apos;entreprise destinataire et la durée. Vous pouvez retirer l&apos;autorisation à tout moment.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {ownHistory.length === 0 && ownReviews.length === 0 ? <p className="text-sm text-muted-foreground">Le partage sera disponible dès qu&apos;un employeur aura enregistré au moins une expérience vérifiée.</p> :
            <form action={shareCareerProfile} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
              <label className="grid gap-1.5 text-sm font-medium">Entreprise destinataire
                <select name="target_organization_id" required defaultValue={context.activeOrganization.id} className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                  {context.organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">Durée de l&apos;autorisation
                <select name="expires_in_days" defaultValue="90" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="30">30 jours</option><option value="90">90 jours</option><option value="180">180 jours</option></select>
              </label>
              <Button type="submit">Autoriser l&apos;accès</Button>
            </form>}
          {shares.filter((share) => share.employee_user_id === context.user.id).map((share) => <div key={share.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
            <div><p className="text-sm font-medium">{organizationById.get(share.target_organization_id) ?? "Entreprise autorisée"}</p><p className="text-xs text-muted-foreground">{share.revoked_at ? "Autorisation retirée" : "Expire le " + new Date(share.expires_at).toLocaleDateString("fr-FR")}</p></div>
            {!share.revoked_at && new Date(share.expires_at).getTime() > Date.now() ? <form action={revokeCareerProfileShare}><input type="hidden" name="target_organization_id" value={share.target_organization_id} /><Button type="submit" variant="outline" size="sm">Retirer l&apos;accès</Button></form> : <Badge variant="outline">Inactif</Badge>}
          </div>)}
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="size-3.5" /> Aucune entreprise ne peut consulter votre historique sans une autorisation active.</p>
        </CardContent>
      </Card>

      {canReadShared ? <Card>
        <CardHeader><CardTitle>Parcours partagés avec notre entreprise</CardTitle><CardDescription>Historique des expériences vérifiées par les employeurs précédents.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {sharedHistory.length === 0 ? <p className="text-sm text-muted-foreground">Aucun parcours ne vous a été partagé pour le moment.</p> :
            sharedHistory.map((item) => <div key={item.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{item.job_title}</p><p className="text-sm text-muted-foreground">{item.organization_name} · {item.location_name}</p></div><Badge variant="outline">{employmentLabels[item.employment_type] ?? item.employment_type}</Badge></div>
              <p className="mt-2 text-xs text-muted-foreground">{item.start_date} → {item.end_date ?? "En cours"}{item.department ? " · " + item.department : ""}</p>
              {item.summary ? <p className="mt-2 whitespace-pre-wrap text-sm">{item.summary}</p> : null}
            </div>)}
        </CardContent>
      </Card> : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Star className="size-5" /> Évaluations professionnelles</CardTitle><CardDescription>Les évaluations sont visibles par l&apos;employé concerné et, avec son accord, par l&apos;entreprise destinataire.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {ownReviews.length === 0 && (!canReadShared || sharedReviews.length === 0) ? <p className="text-sm text-muted-foreground">Aucune évaluation disponible.</p> : null}
          {ownReviews.map((review) => <div key={review.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-medium">{historyByEmployee.get(review.organization_id + ":" + review.employee_id)?.organization_name ?? "Évaluation professionnelle"}</p><p className="text-xs text-muted-foreground">{review.period_start} → {review.period_end}</p></div><Badge variant="secondary">{review.overall_rating}/5</Badge></div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2"><div><p className="text-xs font-semibold text-muted-foreground">Points forts</p><p className="mt-1 whitespace-pre-wrap text-sm">{review.strengths}</p></div><div><p className="text-xs font-semibold text-muted-foreground">Axes d&apos;amélioration</p><p className="mt-1 whitespace-pre-wrap text-sm">{review.improvement_areas}</p></div></div>
            {review.manager_comments ? <p className="mt-3 text-sm">{review.manager_comments}</p> : null}
            {!ownDisputes.some((dispute) => dispute.review_id === review.id && dispute.status !== "resolved") ? <form action={submitCareerReviewDispute} className="mt-3 space-y-2"><input type="hidden" name="review_id" value={review.id} /><label className="grid gap-1 text-xs font-medium">Contester ou commenter cette évaluation<textarea name="message" required minLength={10} maxLength={3000} rows={2} className="rounded-md border border-input bg-card p-3 text-sm" placeholder="Expliquez votre désaccord ou apportez votre réponse." /></label><Button type="submit" size="sm" variant="outline">Envoyer ma réponse</Button></form> : null}
          </div>)}
          {canReadShared ? sharedReviews.map((review) => <div key={review.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{historyByEmployee.get(review.organization_id + ":" + review.employee_id)?.employee_display_name ?? "Profil partagé"} — {historyByEmployee.get(review.organization_id + ":" + review.employee_id)?.job_title ?? "Évaluation"} · {review.period_start} → {review.period_end}</p><Badge variant="secondary">{review.overall_rating}/5</Badge></div><p className="mt-2 text-sm">{review.strengths}</p><p className="mt-1 text-sm text-muted-foreground">{review.improvement_areas}</p></div>) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquareText className="size-5" /> Droit de réponse et contestations</CardTitle><CardDescription>Une évaluation peut être contestée. La réponse de l&apos;employeur et le statut restent visibles dans l&apos;historique partagé.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {disputes.length === 0 ? <p className="text-sm text-muted-foreground">Aucune contestation enregistrée.</p> :
            disputes.map((dispute) => <div key={dispute.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{dispute.employee_user_id === context.user.id ? "Ma contestation" : "Contestation d'un collaborateur"}</p><Badge variant={dispute.status === "resolved" ? "success" : "outline"}>{disputeLabels[dispute.status] ?? dispute.status}</Badge></div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{dispute.message}</p>
              {dispute.response ? <div className="mt-3 rounded-lg bg-muted/50 p-3"><p className="text-xs font-semibold">Réponse de l&apos;employeur</p><p className="mt-1 whitespace-pre-wrap text-sm">{dispute.response}</p></div> : null}
              {canManageCareer && dispute.organization_id === context.activeOrganization.id && dispute.status !== "resolved" ? <form action={respondCareerReviewDispute} className="mt-3 space-y-2"><input type="hidden" name="dispute_id" value={dispute.id} /><label className="grid gap-1 text-xs font-medium">Votre réponse<textarea name="response" required maxLength={3000} rows={2} className="rounded-md border border-input bg-card p-3 text-sm" /></label><div className="flex flex-wrap gap-2"><Button type="submit" size="sm" variant="outline">Répondre</Button><Button type="submit" name="resolve" value="true" size="sm">Répondre et clôturer</Button></div></form> : null}
            </div>)}
        </CardContent>
      </Card>
    </div>
  );
}
