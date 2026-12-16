import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Boxes, History, MapPin, Package } from "lucide-react";

import { reconcileInventoryStock, recordInventoryMovement, transferInventory } from "@/app/actions/inventory";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Stock" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

function formatQuantity(value: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(value);
}

function formatHistoricalQuantity(value: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(value);
}

function movementLabel(type: string): string {
  const labels: Record<string, string> = {
    opening: "Stock initial",
    purchase: "Entrée achat",
    sale: "Vente",
    adjustment: "Ajustement",
    transfer_in: "Transfert entrant",
    transfer_out: "Transfert sortant",
    return: "Retour",
  };
  return labels[type] ?? type;
}

export default async function StockPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("stock");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canRead = permissions.has("stock.read");
  const canManage = permissions.has("stock.manage");
  const canReadSuppliers = permissions.has("suppliers.read");

  if (!canRead) {
    return (
      <Card>
        <CardContent className="p-6">
          <Badge variant="outline">Accès limité</Badge>
          <p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les stocks.</p>
        </CardContent>
      </Card>
    );
  }

  const errorMessages: Record<string, string> = {
    "no-location": "Sélectionnez d'abord un établissement.",
    forbidden: "Votre rôle ne permet pas d'enregistrer un mouvement de stock.",
    invalid: "La quantité doit être un nombre entier. Pour un ajustement, indiquez un entier positif ou négatif.",
    insufficient: "Le stock disponible est insuffisant pour cette opération.",
    save: "Le mouvement n'a pas pu être enregistré. Réessayez.",
    "transfer-invalid": "La quantité à transférer doit être un nombre entier positif (1, 2, 10…). Vérifiez aussi l’établissement choisi.",
    "transfer-insufficient": "Le stock disponible est insuffisant pour effectuer ce transfert.",
    "count-invalid": "Saisissez une quantité entière positive ou zéro.",
    "count-reserved": "La quantité comptée ne peut pas être inférieure aux articles déjà réservés.",
    "count-required": "Cette ancienne quantité décimale doit être confirmée par un comptage physique avant cette opération.",
  };

  if (!context.activeLocation) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Stock"
          description="Consultez les quantités par établissement."
          badge={<Badge variant="info">Données réelles</Badge>}
        />
        <Card>
          <CardContent className="flex min-h-44 flex-col items-center justify-center p-6 text-center">
            <MapPin className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">Aucun établissement sélectionné</p>
            <p className="mt-1 text-xs text-muted-foreground">Choisissez un établissement accessible pour consulter son stock.</p>
            <Link href="/locations" className="mt-4 text-sm font-medium text-primary hover:underline">Voir les établissements</Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const organizationId = context.activeOrganization.id;
  const locationId = context.activeLocation.id;
  const [productsResult, levelsResult, movementsResult, stocktakesResult] = await Promise.all([
    context.supabase
      .from("products")
      .select("id, name, sku, unit_code, low_stock_threshold, track_inventory, is_active")
      .eq("organization_id", organizationId)
      .order("name"),
    context.supabase
      .from("inventory_levels")
      .select("product_id, quantity_on_hand, quantity_reserved, updated_at")
      .eq("organization_id", organizationId)
      .eq("location_id", locationId),
    context.supabase
      .from("inventory_movements")
      .select("id, product_id, supplier_id, movement_type, quantity_delta, note, created_at")
      .eq("organization_id", organizationId)
      .eq("location_id", locationId)
      .order("created_at", { ascending: false })
      .limit(20),
    context.supabase
      .from("inventory_stocktakes")
      .select("id, product_id, previous_quantity, counted_quantity, difference, note, created_at")
      .eq("organization_id", organizationId)
      .eq("location_id", locationId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  if (productsResult.error || levelsResult.error || movementsResult.error || stocktakesResult.error) {
    throw new Error("Impossible de charger les informations de stock.");
  }

  const suppliersResult = canReadSuppliers
    ? await context.supabase
        .from("suppliers")
        .select("id, name")
        .eq("organization_id", organizationId)
        .eq("is_active", true)
        .order("name")
    : { data: [], error: null };
  if (suppliersResult.error) {
    throw new Error("Impossible de charger les fournisseurs.");
  }

  const allProducts = productsResult.data ?? [];
  const products = allProducts.filter((product) => product.track_inventory);
  const activeProducts = products.filter((product) => product.is_active);
  const levels = levelsResult.data ?? [];
  const movements = movementsResult.data ?? [];
  const stocktakes = stocktakesResult.data ?? [];
  const levelByProduct = new Map(levels.map((level) => [level.product_id, level]));
  const productsToReconcile = activeProducts.filter((product) => {
    const level = levelByProduct.get(product.id);
    return !Number.isSafeInteger(Number(level?.quantity_on_hand ?? 0))
      || !Number.isSafeInteger(Number(level?.quantity_reserved ?? 0));
  });
  const stockToReconcileCount = productsToReconcile.length;
  const supplierNames = new Map((suppliersResult.data ?? []).map((supplier) => [supplier.id, supplier.name]));
  const productById = new Map(allProducts.map((product) => [product.id, product]));
  const countableProducts = activeProducts.filter((product) => {
    const level = levelByProduct.get(product.id);
    return Number.isSafeInteger(Number(level?.quantity_on_hand ?? 0))
      && Number.isSafeInteger(Number(level?.quantity_reserved ?? 0));
  });
  const outOfStockCount = countableProducts.filter((product) => {
    const level = levelByProduct.get(product.id);
    return Number(level?.quantity_on_hand ?? 0) - Number(level?.quantity_reserved ?? 0) <= 0;
  }).length;
  const lowStockCount = countableProducts.filter((product) => {
    const threshold = Number(product.low_stock_threshold ?? 0);
    const level = levelByProduct.get(product.id);
    const available = Number(level?.quantity_on_hand ?? 0) - Number(level?.quantity_reserved ?? 0);
    return threshold > 0 && available > 0 && available <= threshold;
  }).length;
  const availableProducts = countableProducts
    .map((product) => ({
      id: product.id,
      name: product.name,
      unit: product.unit_code,
      available: Number(levelByProduct.get(product.id)?.quantity_on_hand ?? 0) -
        Number(levelByProduct.get(product.id)?.quantity_reserved ?? 0),
    }))
    .filter((product) => product.available > 0)
    .sort((a, b) => b.available - a.available)
    .slice(0, 6);
  const maxAvailable = Math.max(1, ...availableProducts.map((product) => product.available));
  const inStockCount = countableProducts.length - outOfStockCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock"
        description={"Établissement : " + context.activeLocation.name}
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <Link
            href="/products"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent"
          >
            Produits <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      {params.success === "transferred" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le transfert a été effectué. Les deux établissements et leurs historiques de stock ont été mis à jour.</p> : null}
      {params.success === "stock-reconciled" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le stock a été mis à jour selon le comptage physique. L’ancienne valeur est conservée dans l’historique.</p> : null}
      {params.success === "movement-recorded" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          Le mouvement de stock a été enregistré.
        </p>
      ) : null}
      {stockToReconcileCount > 0 ? (
        <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
          <strong>{stockToReconcileCount} produit(s) à régulariser :</strong> {productsToReconcile.map((product) => product.name).join(", ")}. {canManage ? "Ne les arrondissez pas. Comptez les articles réellement présents, puis saisissez le nombre entier dans « Inventaire physique »." : "Ne les arrondissez pas. Demandez au responsable de compter les articles réellement présents."}
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMessages[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card className="border-border/70 bg-gradient-to-br from-card to-primary/[0.045] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm text-muted-foreground">Produits suivis</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{activeProducts.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Dans cet établissement</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
              <Package className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card className="border-border/70 bg-gradient-to-br from-card to-chart-5/[0.055] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm text-muted-foreground">Produits sans stock disponible</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{outOfStockCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">Stock disponible inférieur ou égal à zéro</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
              <Boxes className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card className="border-border/70 bg-gradient-to-br from-card to-chart-3/[0.055] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm text-muted-foreground">Alertes de stock faible</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{lowStockCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">Sous le seuil défini sur la fiche produit</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
              <Boxes className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card className="border-border/70 bg-gradient-to-br from-card to-chart-2/[0.055] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm text-muted-foreground">Produits disponibles</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{inStockCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">Avec une quantité entière positive</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-chart-2/10 text-chart-2">
              <Package className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card className="border-border/70 bg-gradient-to-br from-card to-chart-3/[0.055] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm text-muted-foreground">À régulariser</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{stockToReconcileCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">Comptage physique nécessaire</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-chart-3/10 text-chart-3">
              <Boxes className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Card className="overflow-hidden border-border/70 shadow-sm">
          <CardHeader className="border-b bg-muted/20">
            <CardTitle className="text-base">État du stock</CardTitle>
            <CardDescription>Répartition des produits dont les quantités sont déjà en nombres entiers.</CardDescription>
          </CardHeader>
          <CardContent>
            {countableProducts.length > 0 ? (
              <>
                <div className="mx-auto flex size-40 items-center justify-center rounded-full" style={{ background: `conic-gradient(var(--chart-2) 0% ${inStockCount / countableProducts.length * 100}%, var(--chart-5) ${inStockCount / countableProducts.length * 100}% 100%)` }}>
                  <div className="flex size-24 flex-col items-center justify-center rounded-full bg-card text-center">
                    <span className="text-2xl font-semibold tabular-nums">{countableProducts.length}</span>
                    <span className="text-xs text-muted-foreground">Quantités entières</span>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                  <div className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: "var(--chart-2)" }} /><span className="text-muted-foreground">En stock</span><strong className="ml-auto tabular-nums">{inStockCount}</strong></div>
                  <div className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: "var(--chart-5)" }} /><span className="text-muted-foreground">Rupture</span><strong className="ml-auto tabular-nums">{outOfStockCount}</strong></div>
                </div>
              </>
            ) : (
              <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">{stockToReconcileCount > 0 ? "Les quantités existantes doivent être confirmées par un comptage physique avant d’afficher les statistiques." : "Aucun produit avec suivi de stock."}</div>
            )}
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-border/70 shadow-sm">
          <CardHeader className="border-b bg-muted/20">
            <CardTitle className="text-base">Produits les mieux approvisionnés</CardTitle>
            <CardDescription>Classement selon la quantité disponible, après déduction des réservations.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {availableProducts.length > 0 ? availableProducts.map((product) => (
              <div key={product.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{product.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{formatQuantity(product.available)} {product.unit}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${product.available / maxAvailable * 100}%`, background: "var(--chart-1)" }} />
                </div>
              </div>
            )) : (
              <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Aucun stock disponible pour le moment.</div>
            )}
          </CardContent>
        </Card>
      </div>

      {canManage ? (
        <>
        <Card className="overflow-hidden border-border/70 shadow-sm">
          <CardHeader className="border-b bg-gradient-to-r from-muted/30 to-primary/[0.04]">
            <CardTitle className="text-base">Enregistrer un mouvement</CardTitle>
            <CardDescription>
              Les mouvements mettent à jour le stock de cet établissement dans une seule transaction sécurisée.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activeProducts.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
                Aucun produit actif avec suivi de stock. <Link href="/products" className="font-medium text-primary hover:underline">Ajouter un produit</Link>.
              </div>
            ) : (
              <form action={recordInventoryMovement} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  Produit *
                  <select name="product_id" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                    {activeProducts.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}{product.sku ? " · " + product.sku : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Type de mouvement *
                  <select name="movement_type" defaultValue={canReadSuppliers ? "purchase" : "opening"} required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                    <option value="opening">Stock initial</option>
                    {canReadSuppliers ? <option value="purchase">Entrée achat fournisseur</option> : null}
                    <option value="return">Retour client</option>
                    <option value="adjustment">Ajustement (+ ou -)</option>
                  </select>
                </label>
                {canReadSuppliers ? (
                  <label className="grid gap-1.5 text-sm font-medium">
                    Fournisseur (obligatoire pour une entrée achat)
                    <select name="supplier_id" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                      <option value="">Sélectionner un fournisseur</option>
                      {(suppliersResult.data ?? []).map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label className="grid gap-1.5 text-sm font-medium">
                  Quantité *
                  <Input name="quantity" type="number" step="1" required placeholder="Ex. 12 ou -2 pour un ajustement" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Note
                  <Input name="note" maxLength={500} placeholder="Motif ou référence" />
                </label>
                <div className="sm:col-span-2 xl:col-span-4">
                  <Button type="submit">Enregistrer le mouvement</Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-border/70 shadow-sm">
          <CardHeader className="border-b bg-gradient-to-r from-muted/30 to-chart-3/[0.04]">
            <CardTitle className="text-base">Inventaire physique</CardTitle>
            <CardDescription>Comptez les articles réellement présents, puis indiquez le nombre entier. DailyFlow conserve l’ancienne quantité dans l’historique.</CardDescription>
          </CardHeader>
          <CardContent>
            {activeProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun produit actif à compter.</p>
            ) : (
              <form action={reconcileInventoryStock} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  Produit *
                  <select name="product_id" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                    {activeProducts.map((product) => <option key={product.id} value={product.id}>{product.name}{product.sku ? " · " + product.sku : ""}</option>)}
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Nombre réellement présent *
                  <Input name="counted_quantity" type="number" min="0" max="99999999" step="1" required placeholder="Ex. 25" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Note (facultative)
                  <Input name="note" maxLength={500} placeholder="Ex. Comptage du matin" />
                </label>
                <div className="flex items-end"><Button type="submit">Enregistrer le comptage</Button></div>
              </form>
            )}
          </CardContent>
        </Card>
        {context.locations.length > 1 ? (
          <Card className="overflow-hidden border-border/70 shadow-sm">
            <CardHeader className="border-b bg-gradient-to-r from-muted/30 to-chart-2/[0.04]">
              <CardTitle className="text-base">Transférer du stock</CardTitle>
              <CardDescription>Déplacez des quantités entre deux établissements accessibles. Le retrait et l’entrée sont enregistrés dans une seule transaction.</CardDescription>
            </CardHeader>
            <CardContent>
              {activeProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun produit suivi en stock à transférer.</p>
              ) : (
                <form action={transferInventory} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="grid gap-1.5 text-sm font-medium">
                    Produit *
                    <select name="product_id" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                      {activeProducts.map((product) => <option key={product.id} value={product.id}>{product.name}{product.sku ? " · " + product.sku : ""}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Établissement de destination *
                    <select name="destination_location_id" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                      <option value="">Choisir un établissement</option>
                      {context.locations.filter((location) => location.id !== locationId).map((location) => (
                        <option key={location.id} value={location.id}>{location.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Quantité à transférer *
                    <Input name="quantity" type="number" min="1" step="1" required placeholder="Ex. 5" />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Note
                    <Input name="note" maxLength={500} placeholder="Motif ou référence" />
                  </label>
                  <div className="sm:col-span-2 xl:col-span-4">
                    <Button type="submit">Confirmer le transfert</Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        ) : null}
        </>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="text-sm text-muted-foreground">Votre rôle peut consulter le stock, mais pas enregistrer de mouvement.</p>
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden border-border/70 shadow-sm">
        <CardHeader className="border-b bg-muted/20">
          <CardTitle className="text-base">Niveaux de stock</CardTitle>
          <CardDescription>Les quantités sont séparées par établissement. Une absence de mouvement correspond à un stock initial de zéro.</CardDescription>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Package className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucun produit suivi en stock</p>
              <p className="mt-1 text-xs text-muted-foreground">Activez le suivi de stock sur vos produits pour les afficher ici.</p>
            </div>
          ) : (
            <div className="df-table-scroll overflow-x-auto rounded-xl border border-border/70" role="region" aria-label="Niveaux de stock, tableau défilant" tabIndex={0}>
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="sticky top-0 bg-muted/70 text-xs text-muted-foreground backdrop-blur-sm">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Produit</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">En stock</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Réservé</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Disponible</th>
                    <th scope="col" className="px-4 py-3 font-medium">État</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {products.map((product) => {
                    const level = levelByProduct.get(product.id);
                    const rawOnHand = Number(level?.quantity_on_hand ?? 0);
                    const rawReserved = Number(level?.quantity_reserved ?? 0);
                    const hasWholeCounts = Number.isSafeInteger(rawOnHand) && Number.isSafeInteger(rawReserved);
                    const onHand = hasWholeCounts ? rawOnHand : 0;
                    const reserved = hasWholeCounts ? rawReserved : 0;
                    const available = onHand - reserved;
                    return (
                      <tr key={product.id} className="transition-colors hover:bg-accent/40">
                        <td className="px-4 py-3">
                          <p className="font-medium">{product.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {product.sku || "Sans SKU"} · {product.unit_code}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{hasWholeCounts ? formatQuantity(onHand) : "À régulariser"}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{hasWholeCounts ? formatQuantity(reserved) : "—"}</td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">{hasWholeCounts ? formatQuantity(available) : "—"}</td>
                        <td className="px-4 py-3">
                          <Badge variant={!product.is_active ? "secondary" : !hasWholeCounts ? "warning" : available <= 0 ? "secondary" : Number(product.low_stock_threshold ?? 0) > 0 && available <= Number(product.low_stock_threshold) ? "warning" : "success"}>
                            {!product.is_active ? "Archivé" : !hasWholeCounts ? "À régulariser" : available <= 0 ? "Rupture" : Number(product.low_stock_threshold ?? 0) > 0 && available <= Number(product.low_stock_threshold) ? "Stock faible" : "En stock"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {stocktakes.length > 0 ? (
        <Card className="overflow-hidden border-border/70 shadow-sm">
          <CardHeader className="border-b bg-muted/20">
            <CardTitle className="text-base">Historique des inventaires physiques</CardTitle>
            <CardDescription>Les derniers comptages enregistrés, avec conservation de l’ancienne quantité.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="df-table-scroll overflow-x-auto rounded-xl border border-border/70" role="region" aria-label="Historique des inventaires physiques" tabIndex={0}>
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-muted/70 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Date</th>
                    <th scope="col" className="px-4 py-3 font-medium">Produit</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Ancienne valeur</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Quantité comptée</th>
                    <th scope="col" className="px-4 py-3 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {stocktakes.map((stocktake) => (
                    <tr key={stocktake.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(stocktake.created_at))}</td>
                      <td className="px-4 py-3 font-medium">{productById.get(stocktake.product_id)?.name ?? "Produit"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{formatHistoricalQuantity(Number(stocktake.previous_quantity))}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(Number(stocktake.counted_quantity))}</td>
                      <td className="px-4 py-3 text-muted-foreground">{stocktake.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}
      <Card className="overflow-hidden border-border/70 shadow-sm">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex items-center gap-2">
            <History className="size-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle className="text-base">Mouvements récents</CardTitle>
          </div>
          <CardDescription>Les 20 derniers mouvements enregistrés pour cet établissement.</CardDescription>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <div className="flex min-h-32 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <History className="mb-2 size-5 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucun mouvement enregistré</p>
              <p className="mt-1 text-xs text-muted-foreground">Les entrées et ajustements apparaîtront ici.</p>
            </div>
          ) : (
            <div className="df-table-scroll overflow-x-auto rounded-xl border border-border/70" role="region" aria-label="Mouvements récents, tableau défilant" tabIndex={0}>
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="sticky top-0 bg-muted/70 text-xs text-muted-foreground backdrop-blur-sm">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Date</th>
                    <th scope="col" className="px-4 py-3 font-medium">Produit</th>
                    <th scope="col" className="px-4 py-3 font-medium">Type</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Quantité</th>
                    <th scope="col" className="px-4 py-3 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {movements.map((movement) => {
                    const product = productById.get(movement.product_id);
                    const delta = Number(movement.quantity_delta);
                    return (
                      <tr key={movement.id} className="transition-colors hover:bg-accent/40">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(movement.created_at))}
                        </td>
                        <td className="px-4 py-3 font-medium">{product?.name ?? "Produit"}</td>
                        <td className="px-4 py-3"><Badge variant="outline">{movementLabel(movement.movement_type)}</Badge></td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {Number.isSafeInteger(delta)
                            ? <>{delta > 0 ? "+" : ""}{formatQuantity(delta)}</>
                            : <span className="text-amber-700" title={"Ancienne valeur enregistrée : " + formatHistoricalQuantity(delta)}>À régulariser</span>}
                        </td>
                        <td className="max-w-xs px-4 py-3 text-muted-foreground">{[movement.note, movement.supplier_id ? `Fournisseur : ${supplierNames.get(movement.supplier_id) ?? "inconnu"}` : null].filter(Boolean).join(" · ") || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
