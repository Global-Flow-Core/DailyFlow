import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ReceiptText } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SaleComposer } from "@/components/sales/sale-composer";
import { completeSale, recordSalePayment, refundCompletedSale, voidSaleDraft } from "@/app/actions/sales";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { currencyExponent, formatMoney, fromMinorUnits, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Ventes" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

function saleStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: "Brouillon",
    completed: "Terminée",
    voided: "Annulée",
    refunded: "Remboursée",
  };
  return labels[status] ?? status;
}

function saleStatusVariant(status: string): "info" | "success" | "secondary" | "outline" {
  if (status === "completed") return "success";
  if (status === "voided") return "secondary";
  if (status === "refunded") return "outline";
  return "info";
}

export default async function SalesPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("sales");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canRead = permissions.has("sales.read");
  const canViewFinancials = permissions.has("finances.read");
  const canViewOwnSalesAmounts = permissions.has("sales.own_amounts.read");
  const canViewSaleAmounts = canViewFinancials || canViewOwnSalesAmounts;
  const canCreate = permissions.has("sales.create");
  const canUpdate = permissions.has("sales.update");
  const canReadCatalog = permissions.has("products.read");
  const canReadCustomers = permissions.has("customers.read");
  
  if (!canRead) {
    return (
      <Card>
        <CardContent className="p-6">
          <Badge variant="outline">Accès limité</Badge>
          <p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les ventes.</p>
        </CardContent>
      </Card>
    );
  }

  const errorMessages: Record<string, string> = {
    "no-location": "Sélectionnez d'abord un établissement.",
    forbidden: "Votre rôle ne permet pas de créer une vente.",
    "invalid-items": "Chaque quantité vendue doit être un nombre entier positif (1, 2, 10…). Vérifiez les produits.",
    products: "Un ou plusieurs produits ne sont plus disponibles dans le catalogue.",
    customer: "Le client sélectionné n'est plus disponible dans cette entreprise.",
    items: "Les lignes de vente n'ont pas pu être enregistrées ; le brouillon a été annulé.",
    currency: "La devise de l'entreprise n'est pas valide.",
    save: "La vente n'a pas pu être créée. Réessayez.",
    stock: "Stock insuffisant : le brouillon est conservé. Ajoutez du stock puis réessayez.",
    "stock-reconcile": "Une ancienne quantité décimale est encore enregistrée. Le responsable doit confirmer le nombre réel dans le module Stock avant de finaliser cette vente.",
    complete: "La vente n'a pas pu être finalisée. Le brouillon est conservé.",
    "already-completed": "Cette vente a déjà été finalisée.",
    cancel: "Le brouillon n’a pas pu être annulé.",
    refund: "Le remboursement n’a pas pu être enregistré.",
    "refund-invalid": "Vérifiez le mode, la référence et la note du remboursement.",
    "refund-unpaid": "Cette vente ne contient aucun paiement confirmé à rembourser.",
    "already-refunded": "Cette vente a déjà été remboursée.",
    "invalid-payment": "Vérifiez le montant : il doit être positif et ne pas dépasser le solde restant.",
    payment: "Le paiement n'a pas pu être enregistré. Réessayez.",
  };

  if (!context.activeLocation) {
    return (
      <div className="space-y-6">
        <PageHeader title="Ventes" description="Consultez les ventes par établissement." badge={<Badge variant="info">Données réelles</Badge>} />
        <Card>
          <CardContent className="flex min-h-40 flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-medium">Aucun établissement sélectionné</p>
            <p className="mt-1 text-xs text-muted-foreground">Choisissez un établissement pour consulter ses ventes.</p>
            <Link href="/locations" className="mt-3 text-sm font-medium text-primary hover:underline">Voir les établissements</Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const organizationId = context.activeOrganization.id;
  const locationId = context.activeLocation.id;
  type SaleRow = { id: string; sale_number: string; customer_id: string | null; status: string; currency: string; total_minor: number | null; paid_minor: number | null; sold_at: string | null; created_at: string; item_count: number | null };
  const saleListPromise = (async (): Promise<SaleRow[]> => {
    if (canViewFinancials) {
      const { data, error } = await context.supabase.rpc("get_sales_financial_rows", {
        p_organization_id: organizationId,
        p_location_id: locationId,
      });
      if (error) throw new Error("Impossible de charger les ventes.");
      const financialRows = (data ?? []) as Array<{
        id: string;
        sale_number: string;
        customer_id: string | null;
        status: string;
        currency: string;
        total_minor: number | string;
        paid_minor: number | string;
        sold_at: string | null;
        created_at: string;
        item_count: number | string;
      }>;
      return financialRows.map((sale) => ({
        ...sale,
        total_minor: Number(sale.total_minor),
        paid_minor: Number(sale.paid_minor),
        item_count: Number(sale.item_count),
      }));
    }

    if (canViewOwnSalesAmounts) {
      const { data, error } = await context.supabase.rpc("get_own_sales_amount_rows", {
        p_organization_id: organizationId,
        p_location_id: locationId,
      });
      if (error) throw new Error("Impossible de charger vos propres ventes.");
      return ((data ?? []) as SaleRow[]).map((sale) => ({
        ...sale,
        total_minor: sale.total_minor === null ? null : Number(sale.total_minor),
        paid_minor: null,
        item_count: Number(sale.item_count),
      }));
    }

    const { data, error } = await context.supabase.rpc("get_sales_operational_rows", {
      p_organization_id: organizationId,
      p_location_id: locationId,
    });
    if (error) throw new Error("Impossible de charger le suivi opérationnel des ventes.");
    return ((data ?? []) as Array<{
      id: string;
      sale_number: string;
      status: string;
      sold_at: string | null;
      created_at: string;
    }>).map((sale) => ({
      ...sale,
      customer_id: null,
      currency: context.activeOrganization.base_currency,
      total_minor: null,
      paid_minor: null,
      item_count: null,
    }));
  })();

  const productsPromise = (async () => {
    if (!canCreate || !canReadCatalog) return [] as Array<{
      id: string; name: string; sku: string | null; price_minor: number; unit_code: string;
    }>;
    const { data, error } = await context.supabase
      .from("products")
      .select("id, name, sku, price_minor, unit_code")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name");
    if (error) throw new Error("Impossible de charger les produits.");
    return (data ?? []).map((product) => ({
      ...product,
      price_minor: Number(product.price_minor),
    }));
  })();

  const customersPromise = (async () => {
    if (!canReadCustomers) return [] as Array<{ id: string; name: string }>;
    const { data, error } = await context.supabase
      .from("customers")
      .select("id, name")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name");
    if (error) throw new Error("Impossible de charger les clients.");
    return data ?? [];
  })();

  const [saleList, products, customers] = await Promise.all([
    saleListPromise,
    productsPromise,
    customersPromise,
  ]);

  const customerNames = new Map(customers.map((customer) => [customer.id, customer.name]));
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const completedSales = saleList.filter((sale) => sale.status === "completed");
  const draftSales = saleList.filter((sale) => sale.status === "draft");
  const collectedAmount = canViewFinancials ? completedSales.reduce((sum, sale) => sum + Number(sale.paid_minor), 0) : 0;
  const completedAmount = canViewSaleAmounts ? completedSales.reduce((sum, sale) => sum + Number(sale.total_minor ?? 0), 0) : 0;
  const voidedSales = saleList.filter((sale) => sale.status === "voided").length;
  const refundedSales = saleList.filter((sale) => sale.status === "refunded").length;
  const statusTotal = saleList.length || 1;
  const completedShare = (completedSales.length / statusTotal) * 100;
  const draftShare = (draftSales.length / statusTotal) * 100;
  const voidedShare = (voidedSales / statusTotal) * 100;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ventes"
        description={"Établissement : " + context.activeLocation.name}
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={canReadCustomers ? (
          <Link href="/customers" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent">
            Clients <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="df-card border-border/70 bg-gradient-to-br from-card to-primary/[0.035] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">{canViewOwnSalesAmounts && !canViewFinancials ? "Mes ventes affichées" : "Ventes affichées"}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{saleList.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">{canViewOwnSalesAmounts && !canViewFinancials ? "Vos 50 opérations récentes au maximum" : "50 opérations récentes au maximum"}</p>
          </CardContent>
        </Card>
        <Card className="df-card">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">{canViewOwnSalesAmounts && !canViewFinancials ? "Mes ventes finalisées" : "Ventes finalisées"}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{completedSales.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">Sur cet établissement</p>
          </CardContent>
        </Card>
        <Card className="df-card">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">En brouillon</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{draftSales.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">À vérifier ou finaliser</p>
          </CardContent>
        </Card>
        {canViewFinancials ? (
          <Card className="df-card">
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Montant encaissé</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">{formatMoney(collectedAmount, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Paiements enregistrés sur les ventes finalisées</p>
            </CardContent>
          </Card>
        ) : canViewOwnSalesAmounts ? (
          <Card className="df-card">
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Total de mes ventes</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">{formatMoney(completedAmount, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Uniquement vos ventes finalisées sur cet établissement</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="df-card">
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Suivi opérationnel</p>
              <p className="mt-2 text-lg font-semibold">Actif</p>
              <p className="mt-1 text-xs text-muted-foreground">Les montants globaux sont réservés aux personnes autorisées.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="df-card">
        <CardHeader>
          <CardTitle className="text-base">{canViewOwnSalesAmounts && !canViewFinancials ? "Vue d'ensemble de mes ventes" : "Vue d&apos;ensemble des ventes"}</CardTitle>
          <CardDescription>{canViewOwnSalesAmounts && !canViewFinancials ? "Répartition de vos propres opérations récentes par statut." : "Répartition des opérations récentes par statut."}</CardDescription>
        </CardHeader>
        <CardContent>
          {saleList.length > 0 ? (
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
              <div
                className="flex size-40 shrink-0 items-center justify-center rounded-full"
                role="img"
                aria-label={`Statuts : ${completedSales.length} finalisées, ${draftSales.length} brouillons, ${voidedSales} annulées et ${refundedSales} remboursées`}
                style={{ background: `conic-gradient(var(--chart-1) 0% ${completedShare}%, var(--chart-2) ${completedShare}% ${completedShare + draftShare}%, var(--chart-3) ${completedShare + draftShare}% ${completedShare + draftShare + voidedShare}%, var(--muted-foreground) ${completedShare + draftShare + voidedShare}% 100%)` }}
              >
                <div className="flex size-24 flex-col items-center justify-center rounded-full bg-card text-center">
                  <span className="text-2xl font-semibold tabular-nums">{saleList.length}</span>
                  <span className="text-xs text-muted-foreground">Opérations</span>
                </div>
              </div>
              <div className="grid w-full max-w-sm gap-4">
                <div className="flex items-center gap-3 text-sm">
                  <span className="size-3 rounded-sm" style={{ background: "var(--chart-1)" }} />
                  <span className="text-muted-foreground">Finalisées</span>
                  <strong className="ml-auto tabular-nums">{completedSales.length}</strong>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="size-3 rounded-sm" style={{ background: "var(--chart-2)" }} />
                  <span className="text-muted-foreground">Brouillons</span>
                  <strong className="ml-auto tabular-nums">{draftSales.length}</strong>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="size-3 rounded-sm" style={{ background: "var(--chart-3)" }} />
                  <span className="text-muted-foreground">Annulées</span>
                  <strong className="ml-auto tabular-nums">{voidedSales}</strong>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="size-3 rounded-sm bg-muted-foreground" />
                  <span className="text-muted-foreground">Remboursées</span>
                  <strong className="ml-auto tabular-nums">{refundedSales}</strong>
                </div>
                {canViewFinancials || canViewOwnSalesAmounts ? (
                  <div className="mt-2 border-t pt-3 text-sm">
                    <span className="text-muted-foreground">{canViewFinancials ? "Valeur des ventes finalisées" : "Valeur de mes ventes finalisées"}</span>
                    <p className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(completedAmount, currency)}</p>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
              Les statistiques apparaîtront après les premières ventes.
            </div>
          )}
        </CardContent>
      </Card>

      {params.success === "sale-refunded" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le retour intégral a été enregistré, les paiements ont été marqués comme remboursés et le stock a été réintégré.</p>
      ) : params.success === "sale-cancelled" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le brouillon a été annulé.</p>
      ) : params.success === "payment-recorded" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le paiement a été enregistré.</p>
      ) : params.success === "sale-completed" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La vente est validée et le stock a été mis à jour. Aucun paiement n&apos;a été enregistré pour le moment.</p>
      ) : params.success === "draft-created" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          Le brouillon de vente a été créé. Il n&apos;est pas encore validé ni encaissé.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMessages[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      {canCreate ? (
        <SaleComposer products={products} customers={customers} currency={currency} canAdjustPricing={canViewFinancials} />
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="text-sm text-muted-foreground">Votre rôle peut consulter les ventes, mais pas en créer.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{canViewOwnSalesAmounts && !canViewFinancials ? "Historique de mes ventes" : "Historique des ventes"}</CardTitle>
          <CardDescription>{canViewOwnSalesAmounts && !canViewFinancials ? `${saleList.length} de vos vente(s) récente(s) dans cet établissement.` : `${saleList.length} vente(s) récente(s) pour cet établissement.`}</CardDescription>
        </CardHeader>
        <CardContent>
          {saleList.length === 0 ? (
            <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <ReceiptText className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucune vente enregistrée</p>
              <p className="mt-1 text-xs text-muted-foreground">Les brouillons et ventes validées apparaîtront ici.</p>
            </div>
          ) : (
            <div className="df-table-scroll overflow-x-auto rounded-xl border border-border/70" role="region" aria-label="Historique des ventes, tableau défilant" tabIndex={0}>
              <table className={`w-full ${canViewFinancials ? "min-w-[900px]" : canViewOwnSalesAmounts ? "min-w-[780px]" : "min-w-[680px]"} text-left text-sm`}>
                <thead className="sticky top-0 bg-muted/70 text-xs text-muted-foreground backdrop-blur-sm">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Vente</th>
                    <th scope="col" className="px-4 py-3 font-medium">Client</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Lignes</th>
                    {canViewSaleAmounts ? <th scope="col" className="px-4 py-3 text-right font-medium">Total</th> : null}
                    {canViewFinancials ? <th scope="col" className="px-4 py-3 text-right font-medium">Payé</th> : null}
                    <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                    <th scope="col" className="px-4 py-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {saleList.map((sale) => (
                    <tr key={sale.id} className="transition-colors hover:bg-accent/40">
                      <td className="px-4 py-3">
                        <p className="font-medium">{sale.sale_number}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(sale.sold_at ?? sale.created_at))}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {sale.customer_id ? customerNames.get(sale.customer_id) ?? "Client" : "Sans client"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{canViewSaleAmounts ? sale.item_count ?? 0 : "—"}</td>
                      {canViewSaleAmounts ? (
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {sale.total_minor === null ? "—" : formatMoney(Number(sale.total_minor), sale.currency as CurrencyCode)}
                        </td>
                      ) : null}
                      {canViewFinancials ? (
                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {formatMoney(Number(sale.paid_minor), sale.currency as CurrencyCode)}
                        </td>
                      ) : null}
                      <td className="px-4 py-3">
                        <Badge variant={saleStatusVariant(sale.status)}>{saleStatusLabel(sale.status)}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        {sale.status === "draft" && canUpdate ? (
                          <div className="flex flex-col gap-2">
                            <form action={completeSale}>
                              <input type="hidden" name="sale_id" value={sale.id} />
                              <button type="submit" className="text-xs font-medium text-primary hover:underline">
                                Finaliser
                              </button>
                            </form>
                            <form action={voidSaleDraft}>
                              <input type="hidden" name="sale_id" value={sale.id} />
                              <button type="submit" className="text-xs font-medium text-destructive hover:underline">
                                Annuler le brouillon
                              </button>
                            </form>
                          </div>
                        ) : sale.status === "completed" && Number(sale.paid_minor) < Number(sale.total_minor) && canUpdate && canViewFinancials ? (
                          <form action={recordSalePayment} className="flex min-w-[250px] flex-col gap-2">
                            <input type="hidden" name="sale_id" value={sale.id} />
                            <input
                              name="payment_amount"
                              type="number"
                              min={currencyExponent(sale.currency as CurrencyCode) === 0 ? "1" : "0.01"}
                              step={currencyExponent(sale.currency as CurrencyCode) === 0 ? "1" : "0.01"}
                              max={String(fromMinorUnits(Number(sale.total_minor) - Number(sale.paid_minor), sale.currency as CurrencyCode))}
                              placeholder={"Solde : " + formatMoney(Number(sale.total_minor) - Number(sale.paid_minor), sale.currency as CurrencyCode)}
                              required
                              className="h-8 rounded-md border border-input bg-card px-2 text-xs"
                            />
                            <select name="payment_method" required defaultValue="cash" className="h-8 rounded-md border border-input bg-card px-2 text-xs">
                              <option value="cash">Espèces</option>
                              <option value="mobile_money">Mobile Money</option>
                              <option value="bank_transfer">Virement</option>
                              <option value="card">Carte</option>
                              <option value="other">Autre</option>
                            </select>
                            <button type="submit" className="text-left text-xs font-medium text-primary hover:underline">
                              Enregistrer le paiement
                            </button>
                          </form>
                        ) : "—"}
                        {sale.status === "completed" && Number(sale.paid_minor) > 0 && canUpdate && canViewFinancials ? (
                          <details className="mt-2 min-w-[230px] rounded-lg border border-border/70 p-2">
                            <summary className="cursor-pointer text-xs font-medium text-destructive">Retour intégral / remboursement</summary>
                            <form action={refundCompletedSale} className="mt-2 flex flex-col gap-2">
                              <input type="hidden" name="sale_id" value={sale.id} />
                              <p className="text-xs text-muted-foreground">
                                Cette opération rembourse les montants encaissés ({formatMoney(Number(sale.paid_minor), sale.currency as CurrencyCode)}), annule le solde restant et réintègre les articles suivis en stock.
                              </p>
                              <select name="refund_method" required defaultValue="cash" className="h-8 rounded-md border border-input bg-card px-2 text-xs">
                                <option value="cash">Espèces</option>
                                <option value="mobile_money">Mobile Money</option>
                                <option value="bank_transfer">Virement</option>
                                <option value="card">Carte</option>
                                <option value="other">Autre</option>
                              </select>
                              <input name="refund_reference" maxLength={160} placeholder="Référence du remboursement" className="h-8 rounded-md border border-input bg-card px-2 text-xs" />
                              <input name="refund_notes" maxLength={500} placeholder="Motif du retour (facultatif)" className="h-8 rounded-md border border-input bg-card px-2 text-xs" />
                              <button type="submit" className="text-left text-xs font-medium text-destructive hover:underline">Confirmer le retour intégral</button>
                            </form>
                          </details>
                        ) : null}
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
        Les brouillons peuvent être finalisés ou annulés. La finalisation vérifie le stock et enregistre sa sortie ; les paiements partiels sont suivis séparément.
      </p>
    </div>
  );
}
