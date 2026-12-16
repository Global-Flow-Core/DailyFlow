import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, FileText, Receipt, Wallet } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { FinanceAnalytics } from "@/components/reports/finance-analytics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getOrganizationSubscription } from "@/lib/subscriptions/server";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Rapports financiers" };

type PageProps = {
  searchParams?: Promise<{ from?: string; to?: string; location?: string }>;
};

type ReportSummary = {
  sales_received_minor: string | number;
  invoice_received_minor: string | number;
  other_revenue_minor: string | number;
  expenses_minor: string | number;
  sale_refunds_minor: string | number;
  invoice_refunds_minor: string | number;
  sales_payment_count: string | number;
  invoice_payment_count: string | number;
  other_revenue_count: string | number;
  expense_count: string | number;
  sale_refund_count: string | number;
  invoice_refund_count: string | number;
};

function dateInTimezone(timeZone: string): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
  }
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function emptySummary(): ReportSummary {
  return {
    sales_received_minor: 0,
    invoice_received_minor: 0,
    other_revenue_minor: 0,
    expenses_minor: 0,
    sale_refunds_minor: 0,
    invoice_refunds_minor: 0,
    sales_payment_count: 0,
    invoice_payment_count: 0,
    other_revenue_count: 0,
    expense_count: 0,
    sale_refund_count: 0,
    invoice_refund_count: 0,
  };
}

function countLabel(count: bigint): string {
  return `${count.toString()} opération${count.toString() === "1" ? "" : "s"}`;
}

function signedMoney(value: bigint, currency: CurrencyCode): string {
  const sign = value > BigInt(0) ? "+" : value < BigInt(0) ? "−" : "";
  const absolute = value < BigInt(0) ? -value : value;
  return `${sign}${formatMoney(absolute, currency)}`;
}

export default async function ReportsPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("reports");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const [permissions, subscription] = await Promise.all([
    getUserPermissionCodes(
      context.supabase,
      context.activeOrganization.id,
      context.user.id,
    ),
    getOrganizationSubscription(
      context.supabase,
      context.activeOrganization.id,
    ),
  ]);
  const canCompareLocations = subscription.features["reports.multi_location"] === true;

  if (!permissions.has("finance.read") || !permissions.has("sales.read")) {
    return (
      <Card>
        <CardContent className="p-6">
          <Badge variant="outline">Accès limité</Badge>
          <p className="mt-3 text-sm text-muted-foreground">
            Votre rôle ne permet pas de consulter les rapports financiers.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (context.locations.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Rapports" description="Analyse des mouvements financiers." />
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-sm font-medium">Aucun établissement sélectionné</p>
            <Link href="/locations" className="mt-3 inline-block text-sm text-primary hover:underline">
              Voir les établissements
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const defaultLocationId = context.activeLocation?.id ?? context.locations[0].id;
  const selectedLocationId =
    params.location === "all" && canCompareLocations
      ? null
      : context.locations.some((location) => location.id === params.location)
        ? params.location!
        : defaultLocationId;
  const reportLocationLabel = selectedLocationId
    ? context.locations.find((location) => location.id === selectedLocationId)?.name ?? "Établissement sélectionné"
    : "Tous les établissements accessibles";
  const today = dateInTimezone(context.activeOrganization.timezone || "Africa/Abidjan");
  const firstDayOfMonth = `${today.slice(0, 7)}-01`;
  const requestedFrom = params.from ?? firstDayOfMonth;
  const requestedTo = params.to ?? today;
  const periodValid =
    isValidDate(requestedFrom) &&
    isValidDate(requestedTo) &&
    requestedTo >= requestedFrom &&
    Date.parse(requestedTo) - Date.parse(requestedFrom) <= 3660 * 86_400_000;
  const from = periodValid ? requestedFrom : firstDayOfMonth;
  const to = periodValid ? requestedTo : today;

  const { data, error } = await context.supabase.rpc("get_finance_report_summary", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: selectedLocationId,
    p_start_date: from,
    p_end_date: to,
  });

  if (error) {
    throw new Error("Impossible de charger les rapports financiers.");
  }

  const summary = ((data ?? [])[0] ?? emptySummary()) as ReportSummary;

  // Six real, non-overlapping intervals keep the trend readable without sample data.
  const startMs = Date.parse(`${from}T00:00:00.000Z`);
  const dayMs = 86_400_000;
  const totalDays = Math.floor((Date.parse(`${to}T00:00:00.000Z`) - startMs) / dayMs) + 1;
  const bucketCount = Math.min(6, totalDays);
  const previousTo = new Date(startMs - dayMs).toISOString().slice(0, 10);
  const previousFrom = new Date(startMs - totalDays * dayMs).toISOString().slice(0, 10);
  const [previousResult, trendResults] = await Promise.all([
    context.supabase.rpc("get_finance_report_summary", {
      p_organization_id: context.activeOrganization.id,
      p_location_id: selectedLocationId,
      p_start_date: previousFrom,
      p_end_date: previousTo,
    }),
    Promise.all(
    Array.from({ length: bucketCount }, async (_, index) => {
      const offsetStart = Math.floor((index * totalDays) / bucketCount);
      const offsetEnd = Math.floor(((index + 1) * totalDays) / bucketCount) - 1;
      const bucketFrom = new Date(startMs + offsetStart * dayMs).toISOString().slice(0, 10);
      const bucketTo = new Date(startMs + offsetEnd * dayMs).toISOString().slice(0, 10);
      const result = await context.supabase.rpc("get_finance_report_summary", {
        p_organization_id: context.activeOrganization.id,
        p_location_id: selectedLocationId,
        p_start_date: bucketFrom,
        p_end_date: bucketTo,
      });
      if (result.error || !result.data?.[0]) return null;
      const bucket = result.data[0] as ReportSummary;
      const receipts = BigInt(bucket.sales_received_minor ?? 0) +
        BigInt(bucket.invoice_received_minor ?? 0) +
        BigInt(bucket.other_revenue_minor ?? 0);
      return {
        label: bucketFrom === bucketTo
          ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(bucketFrom + "T00:00:00Z"))
          : `${bucketFrom.slice(8, 10)}/${bucketFrom.slice(5, 7)}–${bucketTo.slice(8, 10)}/${bucketTo.slice(5, 7)}`,
        receipts: Number(receipts),
        expenses: Number(BigInt(bucket.expenses_minor ?? 0) + BigInt(bucket.sale_refunds_minor ?? 0) + BigInt(bucket.invoice_refunds_minor ?? 0)),
      };
    }),
  ),
  ]);
  if (previousResult.error || !previousResult.data?.[0]) {
    throw new Error("Impossible de charger la comparaison avec la période précédente.");
  }
  if (trendResults.some((point) => point === null)) {
    throw new Error("Impossible de charger l’évolution financière complète.");
  }
  const previousSummary = previousResult.data[0] as ReportSummary;
  const trendPoints = trendResults.filter((point): point is NonNullable<typeof point> => point !== null);
  const salesReceived = BigInt(summary.sales_received_minor ?? 0);
  const invoiceReceived = BigInt(summary.invoice_received_minor ?? 0);
  const otherRevenue = BigInt(summary.other_revenue_minor ?? 0);
  const expenses = BigInt(summary.expenses_minor ?? 0);
  const saleRefunds = BigInt(summary.sale_refunds_minor ?? 0);
  const invoiceRefunds = BigInt(summary.invoice_refunds_minor ?? 0);
  const cashOutflows = expenses + saleRefunds + invoiceRefunds;
  const cashInflows = salesReceived + invoiceReceived + otherRevenue;
  const cashMovement = cashInflows - cashOutflows;
  const previousInflows = BigInt(previousSummary.sales_received_minor ?? 0) + BigInt(previousSummary.invoice_received_minor ?? 0) + BigInt(previousSummary.other_revenue_minor ?? 0);
  const previousOutflows = BigInt(previousSummary.expenses_minor ?? 0) + BigInt(previousSummary.sale_refunds_minor ?? 0) + BigInt(previousSummary.invoice_refunds_minor ?? 0);
  const previousMovement = previousInflows - previousOutflows;
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const comparisonPeriodLabel = `${previousFrom} au ${previousTo}`;

  const entries = [
    {
      label: "Encaissements des ventes",
      amount: salesReceived,
      count: BigInt(summary.sales_payment_count ?? 0),
      description: "Paiements confirmés du point de vente.",
      icon: Wallet,
    },
    {
      label: "Encaissements des factures",
      amount: invoiceReceived,
      count: BigInt(summary.invoice_payment_count ?? 0),
      description: "Règlements reçus sur les factures clients.",
      icon: Receipt,
    },
    {
      label: "Autres revenus",
      amount: otherRevenue,
      count: BigInt(summary.other_revenue_count ?? 0),
      description: "Revenus enregistrés hors ventes et factures.",
      icon: ArrowUpRight,
    },
    {
      label: "Dépenses",
      amount: expenses,
      count: BigInt(summary.expense_count ?? 0),
      description: "Dépenses enregistrées sur la période.",
      icon: ArrowDownRight,
    },
    {
      label: "Remboursements de ventes",
      amount: saleRefunds,
      count: BigInt(summary.sale_refund_count ?? 0),
      description: "Remboursements enregistrés sur les retours de ventes.",
      icon: ArrowDownRight,
    },
    {
      label: "Remboursements de factures",
      amount: invoiceRefunds,
      count: BigInt(summary.invoice_refund_count ?? 0),
      description: "Sorties réellement remboursées au titre des avoirs.",
      icon: ArrowDownRight,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rapports financiers"
        description={`Mouvements financiers : ${reportLocationLabel}.`}
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <Link
            href="/finances"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent"
          >
            Vue finances
          </Link>
        }
      />

      {!canCompareLocations && params.location === "all" ? (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            La comparaison de plusieurs établissements est disponible à partir de la formule Standard.
            Le rapport affiche ici votre établissement actif.
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Période du rapport</CardTitle>
          <CardDescription>Choisissez les dates à analyser. La période maximale est de 10 ans.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action="/reports" method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <label htmlFor="report-location" className="text-sm font-medium">Établissement</label>
              <select
                id="report-location"
                name="location"
                defaultValue={selectedLocationId ?? (canCompareLocations ? "all" : defaultLocationId)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {canCompareLocations ? <option value="all">Tous les établissements accessibles</option> : null}
                {context.locations.map((location) => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 space-y-2">
              <label htmlFor="report-from" className="text-sm font-medium">Du</label>
              <Input id="report-from" name="from" type="date" defaultValue={from} required />
            </div>
            <div className="flex-1 space-y-2">
              <label htmlFor="report-to" className="text-sm font-medium">Au</label>
              <Input id="report-to" name="to" type="date" defaultValue={to} required />
            </div>
            <Button type="submit">Actualiser</Button>
          </form>
          {!periodValid ? (
            <p className="mt-3 text-sm text-destructive">
              La période demandée est invalide. Les données du mois en cours sont affichées.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-muted-foreground">Total des encaissements</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(cashInflows, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Ventes + factures + autres revenus</p>
              <p className="mt-2 text-xs font-medium text-muted-foreground">{signedMoney(cashInflows - previousInflows, currency)} vs période précédente</p>
              <p className="text-[11px] text-muted-foreground">{comparisonPeriodLabel}</p>
            </div>
            <span className="rounded-lg bg-secondary p-3 text-primary"><ArrowUpRight className="size-5" /></span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-muted-foreground">Total des sorties</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(cashOutflows, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Dépenses + remboursements ({countLabel(BigInt(summary.expense_count ?? 0) + BigInt(summary.sale_refund_count ?? 0) + BigInt(summary.invoice_refund_count ?? 0))})</p>
              <p className="mt-2 text-xs font-medium text-muted-foreground">{signedMoney(cashOutflows - previousOutflows, currency)} vs période précédente</p>
              <p className="text-[11px] text-muted-foreground">{comparisonPeriodLabel}</p>
            </div>
            <span className="rounded-lg bg-secondary p-3 text-primary"><ArrowDownRight className="size-5" /></span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-muted-foreground">Mouvement net de trésorerie</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(cashMovement, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Encaissements moins dépenses et remboursements</p>
              <p className="mt-2 text-xs font-medium text-muted-foreground">{signedMoney(cashMovement - previousMovement, currency)} vs période précédente</p>
              <p className="text-[11px] text-muted-foreground">{comparisonPeriodLabel}</p>
            </div>
            <span className="rounded-lg bg-secondary p-3 text-primary"><ChartNoAxesCombined className="size-5" /></span>
          </CardContent>
        </Card>
      </div>

      <FinanceAnalytics
        points={trendPoints}
        currency={currency}
        hasData={trendPoints.length > 0}
        distribution={[
          { label: "Ventes", value: Number(salesReceived), color: "var(--chart-1)" },
          { label: "Factures", value: Number(invoiceReceived), color: "var(--chart-2)" },
          { label: "Autres revenus", value: Number(otherRevenue), color: "var(--chart-3)" },
          { label: "Dépenses", value: Number(expenses), color: "var(--chart-5)" },
          { label: "Remboursements", value: Number(saleRefunds + invoiceRefunds), color: "var(--chart-4)" },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Détail des mouvements</CardTitle>
          <CardDescription>
            Du {from} au {to} · {reportLocationLabel}
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {entries.map((entry) => {
            const Icon = entry.icon;
            return (
              <div key={entry.label} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 rounded-lg bg-secondary p-2 text-primary"><Icon className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="font-medium">{entry.label}</p>
                    <p className="text-sm text-muted-foreground">{entry.description} {countLabel(entry.count)}.</p>
                  </div>
                </div>
                <p className="shrink-0 text-right font-semibold tabular-nums">{formatMoney(entry.amount, currency)}</p>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">Poursuivre la gestion financière</p>
            <p className="text-sm text-muted-foreground">Consultez les factures, les dépenses et les autres revenus enregistrés.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/invoices" className="inline-flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm hover:bg-accent"><FileText className="size-4" /> Factures</Link>
            <Link href="/expenses" className="inline-flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm hover:bg-accent">Dépenses</Link>
            <Link href="/revenues" className="inline-flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm hover:bg-accent">Revenus</Link>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Ce rapport présente les encaissements réellement reçus et les dépenses enregistrées. Il ne représente pas le bénéfice comptable :
        les factures non réglées, les créances, les dettes, les amortissements et les autres ajustements comptables ne sont pas inclus.
        Les paiements des ventes et des factures sont comptés dans des registres séparés.
      </p>
    </div>
  );
}
