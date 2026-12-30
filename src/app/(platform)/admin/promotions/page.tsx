import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { createPlatformSubscriptionPromotion } from "@/app/actions/platform-promotions";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Promotions des abonnements — Administration plateforme" };

// This console depends on the authenticated request and must not be prerendered.
export const instant = false;

type PageProps = {
  searchParams: Promise<{ success?: string; error?: string }>;
};

const plans = [
  { code: "free", label: "Free" },
  { code: "standard", label: "Standard" },
  { code: "premium", label: "Premium" },
  { code: "ultimate", label: "Ultimate" },
  { code: "enterprise", label: "Enterprise" },
] as const;

const errors: Record<string, string> = {
  forbidden: "Votre compte ne possède pas les droits d’administration de facturation de Global Flow Core IX.",
  invalid: "Vérifiez les informations, les plans sélectionnés, la réduction et les dates.",
  "duplicate-code": "Ce code promotionnel existe déjà sur la plateforme.",
  save: "La campagne n’a pas pu être enregistrée. Réessayez.",
};

function dateLabel(value: string | null): string {
  if (!value) return "Non définie";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}

export default async function PlatformPromotionsPage({ searchParams }: PageProps) {
  await connection();
  const supabase = await createClient();
  const [{ data: { user } }, params] = await Promise.all([
    supabase.auth.getUser(),
    searchParams,
  ]);
  if (!user) redirect("/login");

  const { data: accessLevel, error: accessError } = await supabase.rpc("current_platform_admin_level");
  if (accessError || !accessLevel) {
    return (
      <main className="min-h-screen bg-background px-4 py-10">
        <div className="mx-auto max-w-3xl space-y-5">
          <PageHeader title="Administration Global Flow Core IX" description="Espace réservé aux administrateurs de la plateforme." />
          <Card>
            <CardHeader><CardTitle>Accès non autorisé</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>Ce compte n’est pas enregistré comme administrateur de la plateforme.</p>
              <p>Les rôles propriétaire et administrateur des entreprises DailyFlow ne donnent aucun accès à cet espace.</p>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  const { data: promotions, error } = await supabase
    .from("platform_subscription_promotions")
    .select("id, name, code, discount_type, discount_value, eligible_plan_codes, starts_at, ends_at, max_redemptions, max_redemptions_per_org, status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) throw new Error("Impossible de charger les campagnes de promotion plateforme.");

  const canManageBilling = accessLevel === "super_admin" || accessLevel === "billing_admin";

  return (
    <main className="min-h-screen bg-background px-4 py-8 md:px-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <PageHeader
          title="Promotions des abonnements"
          description="Console privée Global Flow Core IX — indépendante des espaces de gestion des entreprises."
          badge={<Badge variant="info">Administration plateforme</Badge>}
        />

        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-5 text-sm">
            <p className="font-semibold">Mode préparation uniquement</p>
            <p className="mt-1 text-muted-foreground">Les campagnes sont créées en brouillon. Aucun code ne modifie le prix d’un abonnement et aucun paiement n’est déclenché tant que la facturation et les webhooks ne sont pas intégrés.</p>
          </CardContent>
        </Card>

        {params.success === "created" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">La campagne a été créée en brouillon.</p> : null}
        {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}

        {canManageBilling ? (
          <Card>
            <CardHeader>
              <CardTitle>Créer une campagne</CardTitle>
              <CardDescription>Seuls les administrateurs plateforme de niveau super_admin ou billing_admin peuvent créer une campagne.</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={createPlatformSubscriptionPromotion} className="grid gap-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                    Nom de la campagne *
                    <Input name="name" minLength={2} maxLength={160} required placeholder="Ex. Lancement DailyFlow" />
                  </label>
                  <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                    Description
                    <textarea name="description" maxLength={1000} rows={3} className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" placeholder="Conditions et détails de l’offre" />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Code promotionnel *
                    <Input name="code" required minLength={3} maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,63}" placeholder="DAILYFLOW20" />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Type de réduction *
                    <select name="discountType" required defaultValue="percentage" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                      <option value="percentage">Pourcentage (%)</option>
                      <option value="fixed_amount">Montant fixe (FCFA)</option>
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Valeur de la réduction *
                    <Input name="discountValue" type="number" min="1" step="1" max="1000000000000" required placeholder="Ex. 20" />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Nombre maximum d’utilisations
                    <Input name="maxRedemptions" type="number" min="1" step="1" placeholder="Illimité si vide" />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Maximum par entreprise
                    <Input name="maxRedemptionsPerOrg" type="number" min="1" step="1" placeholder="Illimité si vide" />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Début de validité
                    <Input name="startsOn" type="date" />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    Fin de validité
                    <Input name="endsOn" type="date" />
                  </label>
                </div>

                <fieldset className="space-y-3 rounded-xl border border-border/70 p-4">
                  <legend className="px-1 text-sm font-semibold">Abonnements concernés *</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {plans.map((plan) => (
                      <label key={plan.code} className="flex items-center gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm">
                        <input type="checkbox" name="eligiblePlans" value={plan.code} className="size-4 accent-primary" />
                        {plan.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit">Créer en brouillon</Button>
                  <span className="text-xs text-muted-foreground">Aucune activation ni facturation automatique.</span>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card><CardContent className="p-5 text-sm text-muted-foreground">Votre niveau d’accès autorise la consultation, mais pas la création de campagnes de facturation.</CardContent></Card>
        )}

        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Campagnes enregistrées</h2>
            <p className="text-sm text-muted-foreground">{promotions?.length ?? 0} campagne(s)</p>
          </div>
          {(promotions ?? []).length ? (
            <div className="grid gap-3">
              {(promotions ?? []).map((promotion) => (
                <Card key={promotion.id}>
                  <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{promotion.name}</p>
                        <Badge variant="outline">{promotion.status}</Badge>
                      </div>
                      <p className="font-mono text-sm text-primary">{promotion.code}</p>
                      <p className="text-xs text-muted-foreground">
                        {promotion.discount_type === "percentage" ? `${promotion.discount_value}%` : `${Number(promotion.discount_value).toLocaleString("fr-FR")} FCFA`}
                        {" · "}Plans : {promotion.eligible_plan_codes.join(", ")}
                      </p>
                      <p className="text-xs text-muted-foreground">{dateLabel(promotion.starts_at)} – {dateLabel(promotion.ends_at)}</p>
                    </div>
                    <div className="text-xs text-muted-foreground sm:text-right">
                      <p>Plafond global : {promotion.max_redemptions ?? "Illimité"}</p>
                      <p>Par entreprise : {promotion.max_redemptions_per_org ?? "Illimité"}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card><CardContent className="p-6 text-sm text-muted-foreground">Aucune campagne de promotion plateforme n’a encore été créée.</CardContent></Card>
          )}
        </section>
      </div>
    </main>
  );
}
