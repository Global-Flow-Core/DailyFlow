import type { Metadata } from "next";
import Link from "next/link";
import { Package, Tags } from "lucide-react";

import { createProduct, updateProduct } from "@/app/actions/catalog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { formatMoney, currencyExponent, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Produits" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

export default async function ProductsPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("products");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const exponent = currencyExponent(currency);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = permissions.has("products.manage");
  const canViewCosts = permissions.has("finances.read");

  const categoriesPromise = context.supabase.from("product_categories").select("id, name, is_active").eq("organization_id", context.activeOrganization.id).order("name");
  const productsPromise = context.supabase
    .from("products")
    .select("id, name, sku, barcode, category_id, unit_code, price_minor, low_stock_threshold, track_inventory, is_active, description, created_at")
    .eq("organization_id", context.activeOrganization.id)
    .order("name");
  const [productsResult, categoriesResult] = await Promise.all([productsPromise, categoriesPromise]);

  if (productsResult.error || categoriesResult.error) {
    throw new Error("Impossible de charger le catalogue.");
  }

  const costByProduct = new Map<string, number | null>();
  if (canViewCosts) {
    const { data, error } = await context.supabase.rpc("get_product_costs", {
      p_organization_id: context.activeOrganization.id,
    });
    if (error) throw new Error("Impossible de charger les coûts des produits.");
    for (const row of data ?? []) costByProduct.set(row.product_id, row.cost_minor === null ? null : Number(row.cost_minor));
  }
  const products = (productsResult.data ?? []).map((product) => ({
    ...product,
    cost_minor: canViewCosts ? costByProduct.get(product.id) ?? null : null,
  }));
  const categories = categoriesResult.data ?? [];
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const activeProducts = products.filter((product) => product.is_active).length;
  const trackedProducts = products.filter((product) => product.track_inventory).length;
  const inactiveProducts = products.length - activeProducts;

  const errorMessages: Record<string, string> = {
    invalid: "Vérifiez le nom et l'unité du produit.",
    "invalid-price": "Le prix doit être un nombre positif valide pour la devise de l'entreprise.",
    duplicate: "Ce SKU ou ce code-barres est déjà utilisé dans votre entreprise.",
    forbidden: "Votre rôle ne permet pas de créer un produit.",
    save: "Le produit n'a pas pu être enregistré. Vérifiez les informations.",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Produits"
        description="Gérez votre catalogue, vos références et les prix partagés entre les établissements."
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <Link
            href="/categories"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent"
          >
            <Tags className="size-4" aria-hidden="true" /> Catégories
          </Link>
        }
      />

      {params.success === "updated" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le produit a été mis à jour.</p> : null}
      {params.success === "created" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          Le produit a été ajouté au catalogue.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMessages[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="relative overflow-hidden border-border/70 bg-gradient-to-br from-card to-primary/[0.045] shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Références au catalogue</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{products.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">Tous les produits enregistrés</p>
          </CardContent>
        </Card>
        <Card className="relative overflow-hidden border-border/70 bg-gradient-to-br from-card to-chart-4/[0.07] shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Produits actifs</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{activeProducts}</p>
            <p className="mt-1 text-xs text-muted-foreground">Disponibles dans le catalogue</p>
          </CardContent>
        </Card>
        <Card className="relative overflow-hidden border-border/70 bg-gradient-to-br from-card to-chart-2/[0.07] shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Suivi de stock</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{trackedProducts}</p>
            <p className="mt-1 text-xs text-muted-foreground">{inactiveProducts} produit(s) archivé(s)</p>
          </CardContent>
        </Card>
      </div>

      {canManage ? (
        <Card className="overflow-hidden border-border/70 shadow-sm">
          <CardHeader className="border-b bg-gradient-to-r from-muted/40 to-primary/[0.04]">
            <CardTitle className="text-base">Ajouter un produit</CardTitle>
            <CardDescription>
              Les prix sont enregistrés en unités mineures dans la devise principale : {currency}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createProduct} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1.5 text-sm font-medium">
                Nom du produit *
                <Input name="name" required minLength={2} maxLength={160} placeholder="Ex. Eau minérale 1,5 L" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                SKU / Référence
                <Input name="sku" maxLength={64} placeholder="Ex. EAU-150" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Code-barres
                <Input name="barcode" maxLength={64} placeholder="Facultatif" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Catégorie
                <select
                  name="category_id"
                  defaultValue=""
                  className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Sans catégorie</option>
                  {categories.filter((category) => category.is_active).map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Prix de vente ({currency}) *
                <Input name="price" type="number" min="0" step={exponent === 0 ? "1" : "0.01"} required placeholder={exponent === 0 ? "2500" : "2.50"} />
              </label>
              {canViewCosts ? <label className="grid gap-1.5 text-sm font-medium">
                Coût d&apos;achat ({currency})
                <Input name="cost" type="number" min="0" step={exponent === 0 ? "1" : "0.01"} placeholder="Facultatif" />
              </label> : null}
              <label className="grid gap-1.5 text-sm font-medium">
                Unité
                <Input name="unit_code" maxLength={24} defaultValue="unité" placeholder="pièce, boîte, carton…" />
                <span className="text-xs font-normal text-muted-foreground">Pour le stock, chaque quantité correspond à un nombre entier d’articles.</span>
              </label>
              <label className="flex items-center gap-2 self-end rounded-md border border-input px-3 py-2.5 text-sm">
                <input type="checkbox" name="track_inventory" defaultChecked className="size-4 accent-primary" />
                Suivre le stock
              </label>
              <div className="sm:col-span-2 xl:col-span-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  Description
                  <Input name="description" maxLength={1000} placeholder="Description facultative du produit" />
                </label>
              </div>
              <div className="sm:col-span-2 xl:col-span-4">
                <Button type="submit"><Package aria-hidden="true" /> Enregistrer le produit</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="text-sm text-muted-foreground">Votre rôle peut consulter le catalogue, mais pas ajouter de produits.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Catalogue produits</CardTitle>
          <CardDescription>{products.length} produit(s) enregistré(s) dans cette entreprise.</CardDescription>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Package className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Le catalogue est vide</p>
              <p className="mt-1 text-xs text-muted-foreground">Ajoutez votre premier produit pour commencer.</p>
            </div>
          ) : (
            <div className="df-table-scroll overflow-x-auto rounded-xl border border-border/70" role="region" aria-label="Catalogue produits, tableau défilant" tabIndex={0}>
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="sticky top-0 bg-muted/70 text-xs text-muted-foreground backdrop-blur-sm">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Produit</th>
                    <th scope="col" className="px-4 py-3 font-medium">Catégorie</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Prix de vente</th>
                    {canViewCosts ? <th scope="col" className="px-4 py-3 text-right font-medium">Coût</th> : null}
                    <th scope="col" className="px-4 py-3 font-medium">Stock</th>
                    <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {products.map((product) => (
                    <tr key={product.id} className="transition-colors hover:bg-accent/40">
                      <td className="px-4 py-3">
                        <p className="font-medium">{product.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {product.sku || "Sans SKU"}{product.barcode ? " · " + product.barcode : ""}
                        </p>
                        {canManage ? (
                          <details className="mt-2 max-w-lg rounded-lg border border-border/70 p-2">
                            <summary className="cursor-pointer text-xs font-medium text-primary">Modifier le produit</summary>
                            <form action={updateProduct} className="mt-3 grid gap-2 sm:grid-cols-2">
                              <input type="hidden" name="product_id" value={product.id} />
                              <label className="grid gap-1 text-xs">Nom<Input name="name" required minLength={2} maxLength={180} defaultValue={product.name} /></label>
                              <label className="grid gap-1 text-xs">SKU<Input name="sku" maxLength={64} defaultValue={product.sku ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Code-barres<Input name="barcode" maxLength={64} defaultValue={product.barcode ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Catégorie
                                <select name="category_id" defaultValue={product.category_id ?? ""} className="h-9 rounded-md border border-input bg-card px-2 text-sm">
                                  <option value="">Sans catégorie</option>
                                  {categories.filter((category) => category.is_active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                                </select>
                              </label>
                              <label className="grid gap-1 text-xs">Prix ({currency})<Input name="price" type="number" min="0" step={exponent === 0 ? "1" : "0.01"} required defaultValue={(Number(product.price_minor) / 10 ** exponent).toFixed(exponent)} /></label>
                              <label className="grid gap-1 text-xs">Unité<Input name="unit_code" maxLength={24} defaultValue={product.unit_code} /></label>
                              <label className="grid gap-1 text-xs">Seuil d’alerte stock<Input name="low_stock_threshold" type="number" min="0" step="1" defaultValue={String(product.low_stock_threshold)} /></label>
                              <label className="grid gap-1 text-xs sm:col-span-2">Description<Input name="description" maxLength={1000} defaultValue={product.description ?? ""} /></label>
                              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="track_inventory" defaultChecked={product.track_inventory} className="size-4 accent-primary" /> Suivi du stock</label>
                              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={product.is_active} className="size-4 accent-primary" /> Produit actif</label>
                              <div className="sm:col-span-2"><Button size="sm" type="submit">Enregistrer les modifications</Button></div>
                            </form>
                          </details>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {product.category_id ? categoryNames.get(product.category_id) ?? "—" : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {formatMoney(Number(product.price_minor), currency)}
                      </td>
                      {canViewCosts ? <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                        {product.cost_minor === null ? "—" : formatMoney(Number(product.cost_minor), currency)}
                      </td> : null}
                      <td className="px-4 py-3">
                        <Badge variant={product.track_inventory ? "outline" : "secondary"}>
                          {product.track_inventory ? "Suivi" : "Non suivi"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={product.is_active ? "success" : "secondary"}>
                          {product.is_active ? "Actif" : "Archivé"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Les produits et leurs prix sont partagés entre les établissements. Les quantités de stock seront suivies séparément pour chaque établissement.
      </p>
    </div>
  );
}
