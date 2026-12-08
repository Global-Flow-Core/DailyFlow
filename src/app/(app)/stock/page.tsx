import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, History, PackagePlus } from "lucide-react";

import { recordStockMovement } from "@/app/actions/commerce";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Stock" };

type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };

const labels: Record<string, string> = {
  opening: "Stock initial", purchase: "Entrée achat", return: "Retour",
  adjustment: "Ajustement", sale: "Vente", transfer_in: "Transfert entrant",
  transfer_out: "Transfert sortant",
};
const errors: Record<string, string> = {
  "no-location": "Sélectionnez un établissement pour consulter son stock.",
  invalid: "Vérifiez les informations du mouvement.",
  "invalid-quantity": "La quantité doit être différente de zéro et comporter au maximum trois décimales.",
  forbidden: "Votre rôle ne permet pas de modifier le stock de cet établissement.",
  "insufficient-stock": "Le stock disponible est insuffisant pour cet ajustement.",
  save: "Le mouvement n'a pas pu être enregistré. Réessayez.",
};
const quantity = (value: number | string) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(Number(value));

export default async function StockPage({ searchParams }: PageProps) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canManage = permissions.has("inventory.manage");
  const params = searchParams ? await searchParams : {};
  const location = context.activeLocation;

  const [productsResult, levelsResult, movementsResult] = await Promise.all([
    context.supabase.from("products").select("id,name,sku")
      .eq("organization_id", context.activeOrganization.id).eq("is_active", true)
      .eq("track_inventory", true).order("name"),
    location ? context.supabase.from("inventory_levels")
      .select("product_id,quantity_on_hand,quantity_reserved")
      .eq("organization_id", context.activeOrganization.id).eq("location_id", location.id)
      : Promise.resolve({ data: [], error: null }),
    location ? context.supabase.from("inventory_movements")
      .select("id,product_id,movement_type,quantity_delta,note,created_at")
      .eq("organization_id", context.activeOrganization.id).eq("location_id", location.id)
      .order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (productsResult.error || levelsResult.error || movementsResult.error) {
    throw new Error("Impossible de charger les données de stock.");
  }

  const products = productsResult.data ?? [];
  const names = new Map(products.map((item) => [item.id, item.name]));
  const levels = new Map((levelsResult.data ?? []).map((item) => [
    item.product_id,
    { onHand: Number(item.quantity_on_hand), reserved: Number(item.quantity_reserved) },
  ]));
  const movements = movementsResult.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Stock"
        description={location ? "Suivi des quantités pour " + location.name + " · " + context.activeOrganization.name : "Suivez les quantités par établissement."}
        badge={<Badge variant="info">Données réelles</Badge>} />
      {params.success === "movement" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le mouvement de stock a été enregistré.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}
      {!location ? <Card><CardContent className="p-5 text-sm text-muted-foreground">Aucun établissement actif. <Link href="/locations" className="text-primary underline">Gérer les établissements</Link>.</CardContent></Card> : <>
        {canManage ? <Card>
          <CardHeader><div className="flex items-center gap-2"><PackagePlus className="size-5 text-primary" /><CardTitle className="text-base">Enregistrer un mouvement</CardTitle></div><CardDescription>Le solde et le journal sont mis à jour dans une seule transaction.</CardDescription></CardHeader>
          <CardContent>{products.length === 0 ? <p className="text-sm text-muted-foreground">Ajoutez d&apos;abord un produit avec suivi du stock.</p> : <form action={recordStockMovement} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="grid gap-1.5 text-sm font-medium">Produit *<select name="product_id" required defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="" disabled>Choisir un produit</option>{products.map((item) => <option key={item.id} value={item.id}>{item.name}{item.sku ? " · " + item.sku : ""}</option>)}</select></label>
            <label className="grid gap-1.5 text-sm font-medium">Type *<select name="movement_type" required defaultValue="purchase" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="opening">Stock initial</option><option value="purchase">Entrée achat</option><option value="return">Retour</option><option value="adjustment">Ajustement (+ ou -)</option></select></label>
            <label className="grid gap-1.5 text-sm font-medium">Quantité *<Input name="quantity" type="number" step="0.001" required placeholder="12 ou -2" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Note<Input name="note" maxLength={1000} placeholder="Motif ou référence" /></label>
            <div className="sm:col-span-2 xl:col-span-4"><Button type="submit">Enregistrer le mouvement</Button></div>
          </form>}</CardContent>
        </Card> : <Card><CardContent className="p-4"><Badge variant="outline">Lecture seule</Badge><p className="mt-2 text-sm text-muted-foreground">Votre rôle peut consulter le stock, mais pas l&apos;ajuster.</p></CardContent></Card>}
        <Card>
          <CardHeader><div className="flex items-center gap-2"><Boxes className="size-5 text-primary" /><CardTitle className="text-base">Niveaux de stock</CardTitle></div><CardDescription>{products.length} produit(s) suivi(s) dans cet établissement.</CardDescription></CardHeader>
          <CardContent>{products.length === 0 ? <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun produit avec suivi de stock.</p> : <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-4 py-3">Produit</th><th className="px-4 py-3 text-right">En stock</th><th className="px-4 py-3 text-right">Réservé</th><th className="px-4 py-3 text-right">Disponible</th></tr></thead><tbody className="divide-y">{products.map((item) => { const level = levels.get(item.id) ?? { onHand: 0, reserved: 0 }; return <tr key={item.id}><td className="px-4 py-3"><p className="font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{item.sku || "Sans référence"}</p></td><td className="px-4 py-3 text-right tabular-nums">{quantity(level.onHand)}</td><td className="px-4 py-3 text-right tabular-nums">{quantity(level.reserved)}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{quantity(level.onHand - level.reserved)}</td></tr>; })}</tbody></table></div>}</CardContent>
        </Card>
        <Card>
          <CardHeader><div className="flex items-center gap-2"><History className="size-5 text-primary" /><CardTitle className="text-base">Mouvements récents</CardTitle></div><CardDescription>Les 30 derniers mouvements de cet établissement.</CardDescription></CardHeader>
          <CardContent>{movements.length === 0 ? <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun mouvement enregistré.</p> : <div className="space-y-2">{movements.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><div><p className="text-sm font-medium">{names.get(item.product_id) ?? "Produit"}</p><p className="text-xs text-muted-foreground">{labels[item.movement_type] ?? item.movement_type}{item.note ? " · " + item.note : ""}</p></div><div className="text-right"><p className="text-sm font-semibold tabular-nums">{Number(item.quantity_delta) > 0 ? "+" : ""}{quantity(item.quantity_delta)}</p><p className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: context.activeOrganization.timezone }).format(new Date(item.created_at))}</p></div></div>)}</div>}</CardContent>
        </Card>
      </>}
    </div>
  );
}
