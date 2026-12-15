import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BadgePercent, CalendarDays, MapPin, Tag } from "lucide-react";

import { changeOrganizationPromotionStatus, createOrganizationPromotion } from "@/app/actions/promotions";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fromMinorUnits, type CurrencyCode } from "@/lib/money";
import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Promotions commerciales" };

type PageProps = {
  searchParams: Promise<{ success?: string; error?: string }>;
};

const errorMessages: Record<string, string> = {
  forbidden: "Votre rôle ne permet pas de gérer les promotions de cette entreprise.",
  invalid: "Vérifiez les champs, les dates, la réduction et les établissements sélectionnés.",
  "invalid-status": "Cette action n\u0027est pas autorisée pour le statut actuel de la promotion.",
  "not-editable": "Cette promotion ne peut plus être modifiée dans son état actuel.",
  "duplicate-code": "Ce code promotionnel existe déjà dans cette entreprise.",
  save: "La promotion n'a pas pu être enregistrée. Réessayez.",
};

function dateLabel(value: string | null): string {
  if (!value) return "Sans limite";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}

export default async function PromotionsSettingsPage({ searchParams }: PageProps) {
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams,
  ]);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = permissions.has("promotions.manage");
  const canRead = canManage || permissions.has("promotions.read");
  if (!canRead) {
    return (
      <div className="space-y-4">
        <PageHeader title="Promotions commerciales" description="Consultez les offres commerciales de votre entreprise." />
        <Card><CardContent className="p-5 text-sm text-muted-foreground">Votre rôle ne vous autorise pas à consulter les promotions de cette entreprise.</CardContent></Card>
      </div>
    );
  }
  const { data: promotions, error } = await context.supabase
    .from("organization_promotions")
    .select("id, name, description, code, discount_type, discount_value, status, starts_at, ends_at, minimum_order_minor, max_redemptions, created_at")
    .eq("organization_id", context.activeOrganization.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    throw new Error("Impossible de charger les promotions de cette entreprise.");
  }

  const locationIds = (promotions ?? []).map((promotion) => promotion.id);
  const { data: targeting, error: targetingError } = locationIds.length
    ? await context.supabase
        .from("organization_promotion_locations")
        .select("promotion_id, location_id")
        .eq("organization_id", context.activeOrganization.id)
        .in("promotion_id", locationIds)
    : { data: [], error: null };

  if (targetingError) {
    throw new Error("Impossible de charger le ciblage des promotions.");
  }

  const targetedLocations = new Map<string, string[]>();
  for (const row of targeting ?? []) {
    const values = targetedLocations.get(row.promotion_id) ?? [];
    values.push(row.location_id);
    targetedLocations.set(row.promotion_id, values);
  }
  const locationNames = new Map(context.locations.map((location) => [location.id, location.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Promotions commerciales"
        description={`Gérez les offres de ${context.activeOrganization.name} et ciblez vos établissements.`}
        badge={<Badge variant="info">Paramètres de l’entreprise</Badge>}
        actions={
          <Button variant="outline" asChild>
            <Link href="/settings"><ArrowLeft className="size-4" /> Retour aux paramètres</Link>
          </Button>
        }
      />

      {params.success === "updated" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">La promotion a été mise à jour.</p> : null}
      {params.success === "paused" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">La promotion a été suspendue.</p> : null}
      {params.success === "archived" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">La promotion a été archivée.</p> : null}
      {params.success === "created" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          La promotion a été enregistrée en brouillon. Elle n’est pas encore appliquée aux ventes.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {errorMessages[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      {canManage ? (
        <Card className="df-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <BadgePercent className="size-5 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Créer une promotion</CardTitle>
            </div>
            <CardDescription>
              Les nouvelles promotions sont enregistrées en brouillon. Leur application aux ventes sera activée après l’intégration du calcul sécurisé des remises.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createOrganizationPromotion} className="grid gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                  Nom de la promotion *
                  <Input name="name" minLength={2} maxLength={160} placeholder="Ex. Offre de fin d’année" required />
                </label>
                <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                  Description
                  <textarea name="description" maxLength={1000} rows={3} placeholder="Décrivez les conditions de l’offre" className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring/30" />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Code promotionnel (facultatif)
                  <Input name="code" maxLength={64} placeholder="EX : BIENVENUE10" />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Type de réduction *
                  <select name="discountType" required defaultValue="percentage" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                    <option value="percentage">Pourcentage (%)</option>
                    <option value="fixed_amount">Montant fixe ({context.activeOrganization.base_currency})</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Valeur de la réduction *
                  <Input name="discountValue" type="number" min="0.01" max="1000000000" step="0.01" placeholder="Ex. 10" required />
                  <span className="text-xs font-normal text-muted-foreground">Pour un pourcentage, la valeur maximale est 100.</span>
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Commande minimum ({context.activeOrganization.base_currency})
                  <Input name="minimumOrder" type="number" min="0" step={context.activeOrganization.base_currency === "XOF" || context.activeOrganization.base_currency === "XAF" ? "1" : "0.01"} placeholder="Aucune condition si vide" />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Nombre maximum d’utilisations
                  <Input name="maxRedemptions" type="number" min="1" step="1" placeholder="Illimité si vide" />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Date de début
                  <Input name="startsOn" type="date" />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Date de fin
                  <Input name="endsOn" type="date" />
                </label>
              </div>

              <div className="space-y-3 rounded-xl border border-border/70 p-4">
                <div className="flex items-center gap-2">
                  <MapPin className="size-4 text-primary" aria-hidden="true" />
                  <p className="text-sm font-semibold">Établissements concernés</p>
                </div>
                <label className="flex items-start gap-3 text-sm">
                  <input type="radio" name="scope" value="all" defaultChecked className="mt-1 accent-primary" />
                  <span><strong>Tous les établissements</strong><span className="block text-xs text-muted-foreground">La promotion sera disponible dans toute l’entreprise.</span></span>
                </label>
                <label className="flex items-start gap-3 text-sm">
                  <input type="radio" name="scope" value="selected" className="mt-1 accent-primary" />
                  <span><strong>Établissements sélectionnés</strong><span className="block text-xs text-muted-foreground">Cochez au moins un établissement ci-dessous.</span></span>
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {context.locations.map((location) => (
                    <label key={location.id} className="flex items-center gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm">
                      <input type="checkbox" name="locationIds" value={location.id} className="size-4 accent-primary" />
                      {location.name}
                    </label>
                  ))}
                </div>
                {context.locations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucun établissement actif accessible. Ajoutez d’abord un établissement.</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit"><Tag className="size-4" /> Enregistrer en brouillon</Button>
                <span className="text-xs text-muted-foreground">Aucune réduction ne sera appliquée automatiquement.</span>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-5">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="mt-2 text-sm text-muted-foreground">Votre rôle permet de consulter les promotions, mais pas d’en créer.</p>
          </CardContent>
        </Card>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Promotions enregistrées</h2>
            <p className="text-sm text-muted-foreground">{promotions?.length ?? 0} promotion(s)</p>
          </div>
          <Badge variant="outline">Données réelles</Badge>
        </div>
        {(promotions ?? []).length ? (
          <div className="grid gap-3">
            {(promotions ?? []).map((promotion) => {
              const selectedIds = targetedLocations.get(promotion.id) ?? [];
              const scopeLabel = selectedIds.length
                ? selectedIds.map((id) => locationNames.get(id) ?? "Établissement").join(", ")
                : "Tous les établissements";
              return (
                <Card key={promotion.id} className="df-card">
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{promotion.name}</p>
                        <Badge variant="outline">{promotion.status === "draft" ? "Brouillon" : promotion.status === "active" ? "Active" : promotion.status === "paused" ? "Suspendue" : "Archivée"}</Badge>
                      </div>
                      {promotion.code ? <p className="text-xs font-semibold tracking-wide text-primary">{promotion.code}</p> : null}
                      {promotion.description ? <p className="text-sm text-muted-foreground">{promotion.description}</p> : null}
                      <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" /> {scopeLabel}</p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarDays className="size-3" /> {dateLabel(promotion.starts_at)} — {dateLabel(promotion.ends_at)}</p>
                    </div>
                    <div className="shrink-0 sm:text-right">
                      <p className="text-xl font-semibold tabular-nums">
                        {Number(promotion.discount_value).toLocaleString("fr-FR")} {promotion.discount_type === "percentage" ? "%" : context.activeOrganization.base_currency}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {promotion.max_redemptions ? `Maximum : ${promotion.max_redemptions} utilisations` : "Sans limite d’utilisations"}
                      </p>
                      {promotion.minimum_order_minor !== null ? (
                        <p className="text-xs text-muted-foreground">
                          Commande minimum : {fromMinorUnits(Number(promotion.minimum_order_minor), context.activeOrganization.base_currency as CurrencyCode).toLocaleString("fr-FR")} {context.activeOrganization.base_currency}
                        </p>
                      ) : null}
                    </div>
                    {canManage ? (
                      <div className="flex flex-wrap gap-2 sm:justify-end">
                        {(promotion.status === "draft" || promotion.status === "paused") ? (
                          <Button variant="outline" size="sm" asChild>
                            <Link href={"/settings/promotions/" + promotion.id + "/edit"}>Modifier</Link>
                          </Button>
                        ) : null}
                        {promotion.status === "active" ? (
                          <form action={changeOrganizationPromotionStatus}>
                            <input type="hidden" name="promotionId" value={promotion.id} />
                            <input type="hidden" name="status" value="paused" />
                            <Button type="submit" size="sm" variant="outline">Suspendre</Button>
                          </form>
                        ) : null}
                        {(promotion.status === "draft" || promotion.status === "paused") ? (
                          <form action={changeOrganizationPromotionStatus}>
                            <input type="hidden" name="promotionId" value={promotion.id} />
                            <input type="hidden" name="status" value="archived" />
                            <Button type="submit" size="sm" variant="ghost">Archiver</Button>
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="flex min-h-36 flex-col items-center justify-center p-6 text-center">
              <Tag className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucune promotion pour le moment</p>
              <p className="mt-1 text-xs text-muted-foreground">Les promotions créées apparaîtront ici.</p>
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
