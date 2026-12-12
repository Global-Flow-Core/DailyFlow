import type { Metadata } from "next";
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
    .select("id, address_line, city")
    .eq("organization_id", context.activeOrganization.id);

  if (locationDetailsError) {
    throw new Error("Impossible de charger les informations des établissements.");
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
          Les informations de l&apos;établissement ont été mises à jour.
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
            Chaque établissement possède ses propres opérations et ses propres accès.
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
                  {location.is_primary ? <Badge variant="info">Principal</Badge> : null}
                </div>
                {canManage ? (
                  <LocationEditForm location={{ ...location, ...details }} />
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Plus className="size-5 text-primary" />
              <CardTitle className="text-base">Ajouter un établissement</CardTitle>
            </div>
            <CardDescription>
              Ajoutez une agence, un magasin, un dépôt ou un autre site de votre entreprise.
            </CardDescription>
          </CardHeader>
          <CardContent><LocationCreateForm /></CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          Seuls le propriétaire et les administrateurs peuvent gérer les établissements.
        </p>
      )}
    </div>
  );
}
