import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";

import { completeSale, createSale } from "@/app/actions/commerce";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Ventes" };
type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };

const errors: Record<string, string> = {
  "no-location": "Sélectionnez un établissement avant d'enregistrer une vente.",
  invalid: "Vérifiez le produit et la quantité.",
  product: "Le produit sélectionné n'est plus actif.",
  customer: "Le client sélectionné n'est plus actif.",
  forbidden: "Votre rôle ne permet pas d'enregistrer cette vente.",
  stock: "Stock insuffisant : la vente reste en brouillon. Ajoutez du stock puis finalisez-la.",
  complete: "La vente reste en brouillon. Vérifiez les lignes et le stock puis réessayez.",
  save: "La vente n'a pas pu être enregistrée. Réessayez.",
};
const statusLabels: Record<string, string> = { draft: "Brouillon", completed: "Terminée", voided: "Annulée", refunded: "Remboursée" };

export default async function SalesPage({ searchParams }: PageProps) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canManage = permissions.has("sales.manage");
  const params = searchParams ? await searchParams : {};
  const location = context.activeLocation;

  const [salesResult, productsResult, customersResult, stockResult] = await Promise.all([
    location ? context.supabase.from("sales").select("id,sale_number,customer_id,status,currency,total_minor,paid_minor,sold_at,created_at")
      .eq("organization_id", context.activeOrganization.id).eq("location_id", location.id)
      .order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
    context.supabase.from("products").select("id,name,sku,price_minor,track_inventory")
      .eq("organization_id", context.activeOrganization.id).eq("is_active", true).order("name"),
    context.supabase.from("customers").select("id,name,company_name")
      .eq("organization_id", context.activeOrganization.id).eq("is_active", true).order("name"),
    location ? context.supabase.from("inventory_levels").select("product_id,quantity_on_hand,quantity_reserved")
      .eq("organization_id", context.activeOrganization.id).eq("location_id", location.id)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (salesResult.error || productsResult.error || customersResult.error || stockResult.error) throw new Error("Impossible de charger les données de vente.");

  const salesRows = salesResult.data ?? [];
  const products = productsResult.data ?? [];
  const customers = customersResult.data ?? [];
  const customerNames = new Map(customers.map((item) => [item.id, item.company_name || item.name]));
  const stock = new Map((stockResult.data ?? []).map((item) => [item.product_id, Number(item.quantity_on_hand) - Number(item.quantity_reserved)]));
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  return (
    <div className="space-y-6">
      <PageHeader title="Ventes" description={location ? "Ventes enregistrées à " + location.name + " · " + context.activeOrganization.name : "Suivez les ventes par établissement."} badge={<Badge variant="info">Données réelles</Badge>} />
      {params.success === "completed" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La vente est enregistrée et le stock a été mis à jour.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}
      {!location ? <Card><CardContent className="p-5 text-sm text-muted-foreground">Aucun établissement actif. <Link href="/locations" className="text-primary underline">Gérer les établissements</Link>.</CardContent></Card> : <>
        {canManage ? <Card>
          <CardHeader><div className="flex items-center gap-2"><ShoppingCart className="size-5 text-primary" /><CardTitle className="text-base">Nouvelle vente</CardTitle></div><CardDescription>Cette première version enregistre une ligne par vente et déduit le stock si le produit est suivi. L&apos;encaissement sera relié au module Finance.</CardDescription></CardHeader>
          <CardContent>{products.length === 0 ? <p className="text-sm text-muted-foreground">Ajoutez d&apos;abord un produit actif au catalogue.</p> : <form action={createSale} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Produit *<select name="product_id" required defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="" disabled>Choisir un produit</option>{products.map((item) => { const available = stock.get(item.id) ?? 0; const disabled = item.track_inventory && available <= 0; return <option key={item.id} value={item.id} disabled={disabled}>{item.name} · {formatMoney(Number(item.price_minor), currency)}{item.track_inventory ? " · stock " + available : " · stock non suivi"}</option>; })}</select></label>
            <label className="grid gap-1.5 text-sm font-medium">Client<select name="customer_id" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Vente sans client</option>{customers.map((item) => <option key={item.id} value={item.id}>{item.company_name || item.name}</option>)}</select></label>
            <label className="grid gap-1.5 text-sm font-medium">Quantité *<Input name="quantity" type="number" min="0.001" max="1000000" step="0.001" required placeholder="1" /></label>
            <div className="sm:col-span-2 xl:col-span-4"><Button type="submit">Enregistrer et finaliser la vente</Button></div>
          </form>}</CardContent>
        </Card> : <Card><CardContent className="p-4"><Badge variant="outline">Lecture seule</Badge><p className="mt-2 text-sm text-muted-foreground">Votre rôle peut consulter les ventes, mais pas en enregistrer.</p></CardContent></Card>}
        <Card>
          <CardHeader><CardTitle className="text-base">Historique des ventes</CardTitle><CardDescription>{salesRows.length} vente(s) affichée(s), 50 maximum.</CardDescription></CardHeader>
          <CardContent>{salesRows.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center"><ShoppingCart className="mx-auto mb-2 size-6 text-muted-foreground" /><p className="text-sm font-medium">Aucune vente enregistrée</p><p className="mt-1 text-xs text-muted-foreground">Les ventes de cet établissement apparaîtront ici.</p></div> : <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-4 py-3">Vente</th><th className="px-4 py-3">Client</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Payé</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y">{salesRows.map((sale) => <tr key={sale.id}><td className="px-4 py-3 font-medium">{sale.sale_number}</td><td className="px-4 py-3 text-muted-foreground">{sale.customer_id ? customerNames.get(sale.customer_id) ?? "Client" : "Sans client"}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatMoney(Number(sale.total_minor), sale.currency as CurrencyCode)}</td><td className="px-4 py-3 text-right tabular-nums">{formatMoney(Number(sale.paid_minor), sale.currency as CurrencyCode)}</td><td className="px-4 py-3"><Badge variant={sale.status === "completed" ? "success" : sale.status === "draft" ? "warning" : "secondary"}>{statusLabels[sale.status] ?? sale.status}</Badge></td><td className="px-4 py-3 text-xs text-muted-foreground">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: context.activeOrganization.timezone }).format(new Date(sale.sold_at ?? sale.created_at))}</td><td className="px-4 py-3">{sale.status === "draft" && canManage ? <form action={completeSale}><input type="hidden" name="sale_id" value={sale.id} /><Button type="submit" size="sm" variant="outline">Finaliser</Button></form> : sale.status === "completed" && Number(sale.paid_minor) < Number(sale.total_minor) ? <span className="text-xs text-muted-foreground">À encaisser</span> : "—"}</td></tr>)}</tbody></table></div>}</CardContent>
        </Card>
      </>}
    </div>
  );
}
