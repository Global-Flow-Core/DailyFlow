import type { Metadata } from "next";
import Link from "next/link";
import { Building2, MapPin, Plus } from "lucide-react";

import { LocationCreateForm } from "@/components/organizations/location-create-form";
import { LocationEditForm } from "@/components/organizations/location-edit-form";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserOrganizationRole } from "@/lib/organizations";

export const metadata: Metadata = { title: "Établissements" };

type LocationsPageProps = {
  searchParams: Promise<{ created?: string; updated?: string; error?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid: "Vérifiez le nom et le code de l'établissement.",
  "duplicate-code": "Ce code est déjà utilisé dans cette entreprise.",
  forbidden: "Vous n'avez pas les droits pour gérer cet établissement.",
  save: "L'établissement n'a pas pu être enregistré. Réessayez.",
  "no-accessible-location": "Aucun établissement accessible n'a été trouvé pour cette entreprise.",
  "subscription-check": "Impossible de vérifier vos abonnements. Réessayez.",
};

export default async function LocationsPage({ searchParams }: LocationsPageProps) {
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

  const { data: locationDetails, error: locationDetailsError } = await context.supabase
    .from("locations")
    .select("id, address_line, city, subscription_id")
    .eq("organization_id", context.activeOrganization.id);

  if (locationDetailsError) {
    throw new Error("Impossible de charger les informations des établissements.");
  }

  let availableSubscriptionCount = 0;
  if (canManage) {
    const { data: subscriptions, error: subscriptionsError } = await context.supabase
      .from("location_addon_subscriptions")
      .select("id")
      .eq("organization_id", context.activeOrganization.id)
      .eq("status", "active")
      .gt("current_period_end", new Date().toISOString());

    if (subscriptionsError) {
      throw new Error("Impossible de vérifier les abonnements des établissements.");
    }

    const usedSubscriptionIds = new Set(
      (locationDetails ?? [])
        .map((location) => location.subscription_id)
        .filter((id): id is string => Boolean(id)),
    );
    availableSubscriptionCount = (subscriptions ?? []).filter(
      (subscription) => !usedSubscriptionIds.has(subscription.id),
    ).length;
  }

  const detailsById = new Map((locationDetails ?? []).map((location) => [location.id, location]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Établissements"
        description={"Gérez les sites rattachés à " + context.activeOrganization.name + "."}
        badge={<Badge variant="outline">{context.locations.length} établissement(s) accessible(s)</Badge>}
      />

      {params.created === "1" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          Le nouvel établissement a été ajouté.
        </p>
      ) : null}
      {params.updated === "1" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          Les informations de l'établissement ont été mises à jour.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {errorMessages[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="size-5 text-primary" />
            <CardTitle className="text-base">Vos établissements</CardTitle>
          </div>
          <CardDescription>
            Le premier établissement est inclus dans le compte. Chaque établissement supplémentaire doit être couvert par un abonnement actif.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {context.locations.map((location) => {
            const details = detailsById.get(location.id);
            return (
              <div key={location.id} className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                      <MapPin className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{location.name}</p>
                      <p className="text-xs text-muted-foreground">Code : {location.code}</p>
                      {details?.city ? <p className="text-xs text-muted-foreground">{details.city}</p> : null}
                    </div>
                  </div>
                  {location.is_primary ? <Badge variant="info">Principal · inclus</Badge> : null}
                </div>
                {canManage ? <LocationEditForm location={{ ...location, ...details }} /> : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canManage && availableSubscriptionCount > 0 ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Plus className="size-5 text-primary" />
              <CardTitle className="text-base">Ajouter un établissement</CardTitle>
            </div>
            <CardDescription>
              {availableSubscriptionCount} abonnement(s) supplémentaire(s) disponible(s). Chaque établissement supplémentaire utilise un abonnement actif.
            </CardDescription>
          </CardHeader>
          <CardContent><LocationCreateForm /></CardContent>
        </Card>
      ) : canManage ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Plus className="size-5 text-primary" />
              <CardTitle className="text-base">Abonnement requis</CardTitle>
            </div>
            <CardDescription>
              Pour ajouter une agence, un magasin, un dépôt ou un autre site à ce compte, vous devez d'abord activer un abonnement supplémentaire.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">Aucun abonnement supplémentaire actif n'est disponible.</p>
            <Link href="/subscription?reason=additional-location" className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
              Voir les abonnements
            </Link>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          Seuls le propriétaire et les administrateurs peuvent gérer les établissements.
        </p>
      )}
    </div>
  );
}
