import { Building2, Coins, Globe2, MapPin } from "lucide-react";

import type { LocationSummary, OrganizationSummary } from "@/lib/organizations";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function BusinessContextCard({
  organization,
  locations,
  activeLocationId,
}: {
  organization: OrganizationSummary;
  locations: LocationSummary[];
  activeLocationId: string | null;
}) {
  const activeLocation = locations.find((location) => location.id === activeLocationId) ?? null;
  const countryName =
    new Intl.DisplayNames(["fr"], { type: "region" }).of(organization.country_code) ??
    organization.country_code;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
              <Building2 className="size-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <CardDescription>Entreprise active</CardDescription>
              <CardTitle className="text-lg">{organization.name}</CardTitle>
            </div>
          </div>
          <Badge variant="outline">Données du compte</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-2 rounded-lg bg-muted/40 p-3">
            <Globe2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Pays</p>
              <p className="truncate text-sm font-medium">{countryName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-muted/40 p-3">
            <Coins className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Devise principale</p>
              <p className="text-sm font-medium">{organization.base_currency}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-muted/40 p-3">
            <Globe2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Fuseau horaire</p>
              <p className="truncate text-sm font-medium">{organization.timezone}</p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Établissements accessibles</p>
              <p className="text-xs text-muted-foreground">
                {locations.length} site(s) selon vos autorisations
              </p>
            </div>
            {activeLocation ? (
              <Badge variant="info">Actif : {activeLocation.name}</Badge>
            ) : (
              <Badge variant="outline">Aucun site accessible</Badge>
            )}
          </div>
          {locations.length > 0 ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {locations.map((location) => (
                <li
                  key={location.id}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{location.name}</p>
                      <p className="text-xs text-muted-foreground">{location.code}</p>
                    </div>
                  </div>
                  {location.id === activeLocationId ? (
                    <Badge variant="info">Sélectionné</Badge>
                  ) : location.is_primary ? (
                    <Badge variant="outline">Principal</Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              Aucun établissement n&apos;est actuellement accessible avec votre compte.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
