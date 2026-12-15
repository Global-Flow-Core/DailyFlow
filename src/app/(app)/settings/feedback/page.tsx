import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Mail, MessageSquareHeart, Star } from "lucide-react";

import {
  saveFeedbackSettings,
  updateCustomerFeedbackStatus,
} from "@/app/actions/feedback";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Avis des clients" };

type FeedbackSettingsPageProps = {
  searchParams: Promise<{ saved?: string; error?: string }>;
};

const statusLabels: Record<string, string> = {
  new: "Nouveau",
  in_progress: "En cours",
  resolved: "Traité",
};
const typeLabels: Record<string, string> = {
  review: "Avis",
  suggestion: "Suggestion",
  complaint: "Réclamation",
};
const notificationLabels: Record<string, string> = {
  pending: "En attente",
  sent: "E-mail envoyé",
  failed: "Échec e-mail",
  not_configured: "E-mail à configurer",
};

export default async function FeedbackSettingsPage({
  searchParams,
}: FeedbackSettingsPageProps) {
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams,
  ]);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = permissions.has("feedback.manage");
  const canRead = canManage || permissions.has("feedback.read");
  if (!canRead) {
    return (
      <div className="space-y-4">
        <PageHeader title="Avis des clients" description="Consultez les retours transmis par vos clients." />
        <Card><CardContent className="p-6 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les avis clients.</CardContent></Card>
      </div>
    );
  }

  const [{ data: settings }, { data: feedback, error }] = await Promise.all([
    canManage
      ? context.supabase
          .from("organization_feedback_settings")
          .select("notification_email, notifications_enabled")
          .eq("organization_id", context.activeOrganization.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    context.supabase
      .from("customer_feedback")
      .select("id, location_id, customer_name, customer_email, rating, feedback_type, message, status, notification_status, created_at")
      .eq("organization_id", context.activeOrganization.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (error) {
    throw new Error("Impossible de charger les avis clients.");
  }

  const locationNames = new Map(
    context.locations.map((location) => [location.id, location.name]),
  );
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
  const publicUrl = host
    ? `${protocol}://${host}/feedback/${context.activeOrganization.id}`
    : `/feedback/${context.activeOrganization.id}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Avis des clients"
        description="Recevez les avis, suggestions et réclamations de vos clients."
        badge={<Badge variant="outline">{feedback?.length ?? 0} retour(s)</Badge>}
        actions={
          <Link href="/settings" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent">
            <ArrowLeft className="size-4" aria-hidden="true" /> Paramètres
          </Link>
        }
      />

      {params.saved === "1" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Vos paramètres d&apos;avis clients ont été enregistrés.</p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {params.error === "forbidden" ? "Vous ne disposez pas des droits nécessaires." : params.error === "email" ? "L&apos;adresse e-mail est invalide." : "Une erreur est survenue. Vérifiez les informations puis réessayez."}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Lien à partager avec vos clients</CardTitle>
          </div>
          <CardDescription>
            Partagez ce lien par WhatsApp, SMS ou affichez-le dans votre établissement. Les clients pourront envoyer leur avis sans créer de compte DailyFlow.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="break-all text-sm font-medium">{publicUrl}</p>
          </div>
          <Link href={publicUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-primary underline underline-offset-4">
            Prévisualiser le formulaire <ExternalLink className="size-4" aria-hidden="true" />
          </Link>
          <p className="text-xs text-muted-foreground">Le formulaire permet de choisir un établissement, de donner une note et de laisser un commentaire.</p>
        </CardContent>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Mail className="size-5 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Notifications par e-mail</CardTitle>
            </div>
            <CardDescription>
              Indiquez l&apos;adresse qui recevra une notification lorsqu&apos;un client envoie un avis.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={saveFeedbackSettings} className="grid gap-4">
              <div className="grid gap-2">
                <label htmlFor="notificationEmail" className="text-sm font-medium">Adresse e-mail de réception</label>
                <input id="notificationEmail" name="notificationEmail" type="email" maxLength={254} defaultValue={settings?.notification_email ?? ""} placeholder="contact@votreentreprise.com" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="notificationsEnabled" defaultChecked={settings?.notifications_enabled ?? true} className="size-4 accent-primary" />
                Activer le formulaire et les notifications
              </label>
              <Button type="submit" className="w-fit">Enregistrer les préférences</Button>
            </form>
            <p className="mt-4 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
              L&apos;envoi automatique nécessite la configuration des variables serveur RESEND_API_KEY, DAILYFLOW_EMAIL_FROM et SUPABASE_SERVICE_ROLE_KEY dans Vercel. Tant qu&apos;elles ne sont pas configurées, les avis restent enregistrés dans DailyFlow mais aucun e-mail ne peut être garanti.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Retours reçus</CardTitle>
          <CardDescription>Les 100 derniers avis, suggestions et réclamations de cette entreprise.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!feedback?.length ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <MessageSquareHeart className="mx-auto size-7 text-muted-foreground" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">Aucun retour pour le moment</p>
              <p className="mt-1 text-xs text-muted-foreground">Les messages envoyés par vos clients apparaîtront ici.</p>
            </div>
          ) : (
            feedback.map((item) => (
              <article key={item.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{item.customer_name}</h2>
                      <Badge variant="outline">{typeLabels[item.feedback_type] ?? item.feedback_type}</Badge>
                      <Badge variant={item.status === "resolved" ? "success" : "secondary"}>{statusLabels[item.status] ?? item.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.customer_email || "E-mail non renseigné"} · {item.location_id ? locationNames.get(item.location_id) ?? "Établissement" : "Entreprise"} · {new Date(item.created_at).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1" aria-label={`Note : ${item.rating} sur 5`}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star key={index} className={`size-4 ${index < item.rating ? "fill-amber-400 text-amber-500" : "text-muted-foreground/30"}`} aria-hidden="true" />
                    ))}
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{item.message}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                  <p className="text-xs text-muted-foreground">Notification : {notificationLabels[item.notification_status] ?? item.notification_status}</p>
                  {canManage ? (
                    <form action={updateCustomerFeedbackStatus} className="flex items-center gap-2">
                      <input type="hidden" name="feedbackId" value={item.id} />
                      <select name="status" defaultValue={item.status} aria-label="Statut du retour" className="h-8 rounded-md border border-input bg-background px-2 text-xs">
                        <option value="new">Nouveau</option>
                        <option value="in_progress">En cours</option>
                        <option value="resolved">Traité</option>
                      </select>
                      <Button type="submit" size="sm" variant="outline">Mettre à jour</Button>
                    </form>
                  ) : null}
                </div>
              </article>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
