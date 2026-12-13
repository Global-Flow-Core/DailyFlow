import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ReceiptText } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SaleComposer } from "@/components/sales/sale-composer";
import { completeSale, recordSalePayment } from "@/app/actions/sales";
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
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canRead = permissions.has("sales.read");
  const canViewFinancials = permissions.has("finances.read");
  const canCreate = permissions.has("sales.create");
  const canUpdate = permissions.has("sales.update");
  const canReadCatalog = permissions.has("products.read");
  const canReadCustomers = permissions.has("customers.read");
  const params = searchParams ? await searchParams : {};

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
    "invalid-items": "Vérifiez les produits et les quantités de la vente.",
    products: "Un ou plusieurs produits ne sont plus disponibles dans le catalogue.",
    customer: "Le client sélectionné n'est plus disponible dans cette entreprise.",
    items: "Les lignes de vente n'ont pas pu être enregistrées ; le brouillon a été annulé.",
    currency: "La devise de l'entreprise n'est pas valide.",
    save: "La vente n'a pas pu être créée. Réessayez.",
    stock: "Stock insuffisant : le brouillon est conservé. Ajoutez du stock puis réessayez.",
    complete: "La vente n'a pas pu être finalisée. Le brouillon est conservé.",
    "already-completed": "Cette vente a déjà été finalisée.",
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
  type SaleRow = {
    id: string; sale_number: string; customer_id: string | null; status: string;
    currency: string; total_minor: number | null; paid_minor: number | null;
    sold_at: string | null; created_at: string;
  };
  let saleList: SaleRow[] = [];
  if (canViewFinancials) {
    const { data, error } = await context.supabase
      .from("sales")
      .select("id, sale_number, customer_id, status, currency, total_minor, paid_minor, sold_at, created_at")
      .eq("organization_id", organizationId)
      .eq("location_id", locationId)
      .order("sold_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Impossible de charger les ventes.");
    saleList = (data ?? []).map((sale) => ({ ...sale, total_minor: Number(sale.total_minor), paid_minor: Number(sale.paid_minor) }));
  } else {
    const { data, error } = await context.supabase
      .from("sales")
      .select("id, sale_number, customer_id, status, sold_at, created_at")
      .eq("organization_id", organizationId)
      .eq("location_id", locationId)
      .order("sold_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Impossible de charger les ventes.");
    saleList = (data ?? []).map((sale) => ({ ...sale, currency: context.activeOrganization.base_currency, total_minor: null, paid_minor: null }));
  }        actions={canReadCustomers ? (
          <Link href="/customers" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent">
            Clients <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
