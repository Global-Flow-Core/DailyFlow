import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";

import { updateOrganizationPromotion } from "@/app/actions/promotions";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes } from "@/lib/permissions";
import { fromMinorUnits, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Modifier une promotion" };

type PageProps = { params: Promise<{ promotionId: string }> };

export default async function EditPromotionPage({ params }: PageProps) {
  const [{ promotionId }, context] = await Promise.all([params, getActiveBusinessContext()]);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("promotions.manage")) {
    return <p className="text-sm text-destructive">Vous n’avez pas l’autorisation de modifier les promotions.</p>;
  }

  const { data: promotion, error } = await context.supabase
    .from("organization_promotions")
    .select("id, name, description, code, discount_type, discount_value, starts_at, ends_at, minimum_order_minor, max_redemptions, status")
    .eq("id", promotionId)
    .eq("organization_id", context.activeOrganization.id)
    .maybeSingle();

  if (error || !promotion) {
    return <p className="text-sm text-muted-foreground">Promotion introuvable dans cette entreprise.</p>;
  }
  if (!["draft", "paused"].includes(promotion.status)) {
    return <p className="text-sm text-muted-foreground">Seules les promotions en brouillon ou suspendues peuvent être modifiées.</p>;
  }

  const { data: targeting } = await context.supabase
    .from("organization_promotion_locations")
    .select("location_id")
    .eq("organization_id", context.activeOrganization.id)
    .eq("promotion_id", promotion.id);
  const selectedIds = new Set((targeting ?? []).map((item) => item.location_id));
  const exponentCurrency = context.activeOrganization.base_currency as CurrencyCode;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modifier une promotion"
        description={promotion.name}
        badge={<Badge variant="outline">{promotion.status === "draft" ? "Brouillon" : "Suspendue"}</Badge>}
        actions={<Button variant="outline" asChild><Link href="/settings/promotions"><ArrowLeft className="size-4" /> Retour</Link></Button>}
      />
      <Card className="df-card">
        <CardHeader>
          <CardTitle className="text-base">Informations de la promotion</CardTitle>
          <CardDescription>Les modifications sont enregistrées de façon sécurisée. La promotion ne sera pas activée automatiquement.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={updateOrganizationPromotion} className="grid gap-5">
            <input type="hidden" name="promotionId" value={promotion.id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium sm:col-span-2">Nom *
                <Input name="name" minLength={2} maxLength={160} required defaultValue={promotion.name} />
              </label>
              <label className="grid gap-2 text-sm font-medium sm:col-span-2">Description
                <textarea name="description" maxLength={1000} rows={3} defaultValue={promotion.description ?? ""} className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
              </label>
              <label className="grid gap-2 text-sm font-medium">Code promotionnel
                <Input name="code" maxLength={64} defaultValue={promotion.code ?? ""} />
              </label>
              <label className="grid gap-2 text-sm font-medium">Type de réduction
                <select name="discountType" defaultValue={promotion.discount_type} className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                  <option value="percentage">Pourcentage (%)</option>
                  <option value="fixed_amount">Montant fixe ({context.activeOrganization.base_currency})</option>
                </select>
              </label>
              <label className="grid gap-2 text-sm font-medium">Valeur *
                <Input name="discountValue" type="number" min="0.01" step="0.01" required defaultValue={String(promotion.discount_value)} />
              </label>
              <label className="grid gap-2 text-sm font-medium">Commande minimum ({context.activeOrganization.base_currency})
                <Input name="minimumOrder" type="number" min="0" step={exponentCurrency === "XOF" || exponentCurrency === "XAF" ? "1" : "0.01"} defaultValue={promotion.minimum_order_minor === null ? "" : String(fromMinorUnits(Number(promotion.minimum_order_minor), exponentCurrency))} />
              </label>
              <label className="grid gap-2 text-sm font-medium">Maximum d’utilisations
                <Input name="maxRedemptions" type="number" min="1" step="1" defaultValue={promotion.max_redemptions === null ? "" : String(promotion.max_redemptions)} />
              </label>
              <label className="grid gap-2 text-sm font-medium">Date de début
                <Input name="startsOn" type="date" defaultValue={promotion.starts_at?.slice(0, 10) ?? ""} />
              </label>
              <label className="grid gap-2 text-sm font-medium">Date de fin
                <Input name="endsOn" type="date" defaultValue={promotion.ends_at?.slice(0, 10) ?? ""} />
              </label>
            </div>
            <div className="space-y-3 rounded-xl border border-border/70 p-4">
              <p className="text-sm font-semibold">Établissements concernés</p>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="scope" value="all" defaultChecked={selectedIds.size === 0} />
                Tous les établissements
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="scope" value="selected" defaultChecked={selectedIds.size > 0} />
                Établissements sélectionnés
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {context.locations.map((location) => (
                  <label key={location.id} className="flex items-center gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm">
                    <input type="checkbox" name="locationIds" value={location.id} defaultChecked={selectedIds.has(location.id)} />
                    {location.name}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit"><Save className="size-4" /> Enregistrer les modifications</Button>
              <span className="text-xs text-muted-foreground">La promotion conserve son statut actuel.</span>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
