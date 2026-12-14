import type { Metadata } from "next";
import Link from "next/link";
import { Building2, CalendarClock, CreditCard, LockKeyhole } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Abonnements" };

type SubscriptionPageProps = {
  searchParams: Promise<{ reason?: string }>;
};

const statusLabels: Record<string, string> = {
  active: "Actif",
  pending: "En attente de paiement",
  past_due: "Paiement en retard",
  canceled: "Résilié",
  expired: "Expiré",
  refunded: "Remboursé",
};

export default async function SubscriptionPage({ searchParams }: SubscriptionPageProps) {
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams,
  ]);
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = role === "owner" || role === "admin";

  if (!canManage) {
    return (
      <div className="space-y-6">
        <PageHeader title="Abonnements" description="Consultez les règles d'abonnement de votre entreprise." />
        <Card>
          <CardContent className="flex items-start gap-3 py-6">
            <LockKeyhole className="mt-0.5 size-5 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-medium">Accès réservé</p>
              <p className="text-sm text-muted-foreground">Seuls le propriétaire et les administrateurs peuvent consulter les abonnements.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const [locationsResult, subscriptionsResult] = await Promise.all([
    context.supabase
      .from("locations")
      .select("id, name, is_primary, subscription_id")
      .eq("organization_id", context.activeOrganization.id)
      .order("created_at", { ascending: true }),
    context.supabase
      .from("location_addon_subscriptions")
      .select("id, status, current_period_start, current_period_end, created_at")
      .eq("organization_id", context.activeOrganization.id)
      .order("created_at", { ascending: false }),
  ]);

  if (locationsResult.error || subscriptionsResult.error) {
    throw new Error("Impossible de charger les abonnements de l'entreprise.");
  }

  const locations = locationsResult.data ?? [];
  const subscriptions = subscriptionsResult.data ?? [];
  const activeSubscriptions = subscriptions.filter(
    (item) => item.status === "active" && item.current_period_end && new Date(item.current_period_end).getTime() > Date.now(),
  );
  const activeSubscriptionIds = new Set(activeSubscriptions.map((item) => item.id));
  const coveredLocations = locations.filter(
    (item) => item.subscription_id && activeSubscriptionIds.has(item.subscription_id),
  );
  const primaryCount = locations.filter((item) => item.is_primary).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abonnements"
        description={"Gérez les abonnements des établissements de " + context.activeOrganization.name + "."}
        badge={<Badge variant="outline">{activeSubscriptions.length} abonnement(s) actif(s)</Badge>}
      />

      {params.reason === "additional-location" ? (
        <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
          Pour ajouter un établissement supplémentaire, vous devez d'abord disposer d'un abonnement actif dédié.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Établissement inclus</CardDescription>
            <CardTitle className="text-2xl">{primaryCount}</CardTitle>
          </CardHeader>
          <CardContent><p className="text-xs text-muted-foreground">Le premier établissement du compte est inclus dans l'offre de base.</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Établissements supplémentaires couverts</CardDescription>
            <CardTitle className="text-2xl">{coveredLocations.length}</CardTitle>
          </CardHeader>
          <CardContent><p className="text-xs text-muted-foreground">Chaque établissement supplémentaire doit avoir son propre abonnement actif.</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Abonnements actifs disponibles</CardDescription>
            <CardTitle className="text-2xl">{Math.max(0, activeSubscriptions.length - coveredLocations.length)}</CardTitle>
          </CardHeader>
          <CardContent><p className="text-xs text-muted-foreground">Abonnements payés non encore affectés à un établissement.</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="size-5 text-primary" />
            <CardTitle className="text-base">Couverture des établissements</CardTitle>
          </div>
          <CardDescription>Un abonnement supplémentaire couvre un seul établissement à la fois.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {locations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun établissement trouvé.</p>
          ) : locations.map((location) => {
            const isCovered = location.is_primary || Boolean(location.subscription_id && activeSubscriptionIds.has(location.subscription_id));
            return (
              <div key={location.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{location.name}</p>
                  <p className="text-xs text-muted-foreground">{location.is_primary ? "Inclus dans l'offre de base" : "Établissement supplémentaire"}</p>
                </div>
                <Badge variant={isCovered ? "success" : "destructive"}>
                  {isCovered ? (location.is_primary ? "Inclus" : "Abonné") : "Abonnement requis"}
                </Badge>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CreditCard className="size-5 text-primary" />
            <CardTitle className="text-base">Historique des abonnements</CardTitle>
          </div>
          <CardDescription>Les abonnements sont activés uniquement après confirmation du paiement par le prestataire.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {subscriptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun abonnement supplémentaire n'a encore été enregistré.</p>
          ) : subscriptions.map((subscription) => (
            <div key={subscription.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="size-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Abonnement établissement</p>
                  <p className="text-xs text-muted-foreground">Créé le {new Date(subscription.created_at).toLocaleDateString("fr-FR")}</p>
                  {subscription.current_period_end ? <p className="text-xs text-muted-foreground">Échéance : {new Date(subscription.current_period_end).toLocaleDateString("fr-FR")}</p> : null}
                </div>
              </div>
              <Badge variant={subscription.status === "active" ? "success" : "secondary"}>
                {statusLabels[subscription.status] ?? subscription.status}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Paiement des établissements supplémentaires</CardTitle>
          <CardDescription>La règle d'abonnement est maintenant appliquée à la création des établissements.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">
            L'achat et le renouvellement en ligne ne sont pas encore activés. Ils seront connectés à SasPay après configuration sécurisée des identifiants de paiement et validation du parcours de paiement.
          </p>
          <p className="text-xs text-muted-foreground">
            Aucun paiement ne sera considéré comme réussi à partir d'une simple redirection : l'activation dépendra d'une confirmation vérifiée côté serveur.
          </p>
          <Link href="/locations" className="inline-flex h-9 items-center justify-center rounded-md border px-4 text-sm font-medium">
            Retour aux établissements
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
