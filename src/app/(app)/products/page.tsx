import type { Metadata } from "next";
import { Package, Plus } from "lucide-react";

import { createProduct, setProductActive } from "@/app/actions/catalog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserOrganizationPermissions } from "@/lib/organizations";
import { currencyExponent, formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Produits" };

type ProductsPageProps = {
  searchParams: Promise<{ created?: string; updated?: string; error?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid: "Vérifiez les informations du produit.",
  "invalid-price": "Le prix ou le coût n'est pas valide pour la devise de l&apos;entreprise.",
  duplicate: "Ce SKU ou ce code-barres est déjà utilisé dans cette entreprise.",
  forbidden: "Votre rôle ne permet pas de gérer le catalogue.",
  save: "Le produit n'a pas pu être enregistré. Réessayez.",
};

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams,
  ]);

  const [productsResult, categoriesResult, permissions] = await Promise.all([
    context.supabase
      .from("products")
      .select("id, name, sku, barcode, category_id, price_minor, unit_code, track_inventory, is_active")
      .eq("organization_id", context.activeOrganization.id)
      .order("name")
      .limit(100),
    context.supabase
      .from("product_categories")
      .select("id, name, is_active")
      .eq("organization_id", context.activeOrganization.id)
      .order("name"),
    getUserOrganizationPermissions(
      context.supabase,
      context.activeOrganization.id,
      context.user.id,
    ),
  ]);

  if (productsResult.error || categoriesResult.error) {
    throw new Error("Impossible de charger le catalogue.");
  }

  const products = productsResult.data ?? [];
  const categories = categoriesResult.data ?? [];
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const canManage = permissions.includes("catalog.manage");
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const digits = currencyExponent(currency);
  const step = digits === 0 ? "1" : "0." + "0".repeat(Math.max(0, digits - 1)) + "1";

  const stockResult = context.activeLocation
    ? await context.supabase
        .from("inventory_levels")
        .select("product_id, quantity_on_hand")
        .eq("organization_id", context.activeOrganization.id)
        .eq("location_id", context.activeLocation.id)
    : { data: [], error: null };
  if (stockResult.error) {
    throw new Error("Impossible de charger les niveaux de stock.");
  }
  const stockByProduct = new Map(
    (stockResult.data ?? []).map((row) => [row.product_id, Number(row.quantity_on_hand)]),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Produits"
        description={"Catalogue de " + context.activeOrganization.name + " · " + context.activeOrganization.base_currency}
        badge={<Badge variant="outline">{products.length} produit(s)</Badge>}
      />

      {params.created === "1" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Le produit a été ajouté au catalogue.</p> : null}
      {params.updated === "1" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Le statut du produit a été mis à jour.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{errorMessages[params.error] ?? "Une erreur est survenue."}</p> : null}

      {canManage ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Plus className="size-5 text-primary" />
              <CardTitle className="text-base">Ajouter un produit</CardTitle>
            </div>
            <CardDescription>Le prix est enregistré dans la plus petite unité de la devise de l&apos;entreprise. Le stock sera alimenté par un mouvement dédié.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createProduct} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <label htmlFor="name" className="text-sm font-medium">Nom du produit *</label>
                <Input id="name" name="name" placeholder="Ex. : Ordinateur portable" maxLength={180} required />
              </div>
              <div className="space-y-2">
                <label htmlFor="sku" className="text-sm font-medium">Référence / SKU</label>
                <Input id="sku" name="sku" placeholder="Ex. : ORDI-001" maxLength={64} />
              </div>
              <div className="space-y-2">
                <label htmlFor="barcode" className="text-sm font-medium">Code-barres</label>
                <Input id="barcode" name="barcode" placeholder="EAN / code-barres" maxLength={64} />
              </div>
              <div className="space-y-2">
                <label htmlFor="categoryId" className="text-sm font-medium">Catégorie</label>
                <select id="categoryId" name="categoryId" defaultValue="" className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm">
                  <option value="">Sans catégorie</option>
                  {categories.filter((category) => category.is_active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="unitCode" className="text-sm font-medium">Unité</label>
                <select id="unitCode" name="unitCode" defaultValue="unit" className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm">
                  <option value="unit">Unité</option><option value="kg">Kilogramme</option><option value="g">Gramme</option><option value="l">Litre</option><option value="m">Mètre</option><option value="pack">Paquet</option><option value="box">Carton</option><option value="hour">Heure</option>
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="price" className="text-sm font-medium">Prix de vente ({context.activeOrganization.base_currency}) *</label>
                <Input id="price" name="price" type="number" min="0" step={step} placeholder={digits === 0 ? "15000" : "150.00"} required />
              </div>
              <div className="space-y-2">
                <label htmlFor="cost" className="text-sm font-medium">Coût d&apos;achat ({context.activeOrganization.base_currency})</label>
                <Input id="cost" name="cost" type="number" min="0" step={step} placeholder={digits === 0 ? "10000" : "100.00"} />
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" name="trackInventory" defaultChecked className="size-4 rounded border-input accent-primary" />
                Suivre le stock de ce produit
              </label>
              <div className="sm:col-span-2"><Button type="submit">Enregistrer le produit</Button></div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Package className="size-5 text-primary" />
            <CardTitle className="text-base">Catalogue des produits</CardTitle>
          </div>
          <CardDescription>Les produits sont partagés par toute l&apos;entreprise ; le stock affiché correspond à l&apos;établissement actif.</CardDescription>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <div className="rounded-xl border border-dashed px-4 py-10 text-center">
              <Package className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-medium">Aucun produit enregistré</p>
              <p className="mt-1 text-sm text-muted-foreground">{canManage ? "Ajoutez le premier produit de votre catalogue." : "Les produits apparaîtront ici lorsque votre entreprise en aura créé."}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead><tr className="border-b text-xs text-muted-foreground"><th className="px-3 py-3 font-medium">Produit</th><th className="px-3 py-3 font-medium">Catégorie</th><th className="px-3 py-3 font-medium">Prix</th><th className="px-3 py-3 font-medium">Stock · {context.activeLocation?.name ?? "—"}</th><th className="px-3 py-3 font-medium">Statut</th><th className="px-3 py-3 font-medium">Action</th></tr></thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id} className="border-b last:border-0">
                      <td className="px-3 py-3"><p className="font-medium">{product.name}</p><p className="text-xs text-muted-foreground">{product.sku || product.barcode || "Sans référence"} · {product.unit_code}</p></td>
                      <td className="px-3 py-3 text-muted-foreground">{product.category_id ? categoryNames.get(product.category_id) ?? "Catégorie inactive" : "—"}</td>
                      <td className="px-3 py-3 font-medium tabular-nums">{formatMoney(product.price_minor, currency)}</td>
                      <td className="px-3 py-3 tabular-nums">{product.track_inventory ? stockByProduct.get(product.id) ?? 0 : "Non suivi"}</td>
                      <td className="px-3 py-3"><Badge variant={product.is_active ? "success" : "secondary"}>{product.is_active ? "Actif" : "Inactif"}</Badge></td>
                      <td className="px-3 py-3">
                        {canManage ? <form action={setProductActive}><input type="hidden" name="productId" value={product.id} /><input type="hidden" name="isActive" value={String(!product.is_active)} /><Button type="submit" size="sm" variant="outline">{product.is_active ? "Désactiver" : "Réactiver"}</Button></form> : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
