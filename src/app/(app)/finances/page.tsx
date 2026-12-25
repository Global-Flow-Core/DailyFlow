import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, CircleDollarSign, FileText, Receipt, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getOrganizationSubscription } from "@/lib/subscriptions/server";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Financement" };

type FinanceSummary = {
  sales_received_minor: number | string;
  invoice_received_minor: number | string;
  other_revenue_minor: number | string;
  expenses_minor: number | string;
  sale_refunds_minor: number | string;
  invoice_refunds_minor: number | string;
  sales_payment_count: number | string;
  invoice_payment_count: number | string;
  other_revenue_count: number | string;
  expense_count: number | string;
  sale_refund_count: number | string;
  invoice_refund_count: number | string;
};
type TrendPoint = { label: string; revenue: number; expenses: number; net: number };
type PageProps = {
  searchParams?: Promise<{ period?: string; from?: string; to?: string; location?: string }>;
};

function datePartsInTimezone(timeZone: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
  }
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day) };
}
function isoDate(date: Date) { return date.toISOString().slice(0, 10); }
function addIsoDays(value: string, days: number) {
  const date = new Date(value + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + days);
  return isoDate(date);
}
function startOfDayUtc(value: string, timeZone: string) {
  const [year, month, day] = value.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  let guess = targetUtc;
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map((part) => [part.type, part.value]));
    const localAsUtc = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second),
    );
    const next = targetUtc - (localAsUtc - guess);
    if (next === guess) break;
    guess = next;
  }
  return new Date(guess).toISOString();
}
function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function linePath(values: number[], max: number) {
  if (!values.length) return "";
  const width = 720, height = 190;
  return values.map((value, index) => {
    const x = 24 + (index * (width - 48)) / Math.max(values.length - 1, 1);
    const y = height - 18 - (value / max) * (height - 36);
    return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
}
function cashIn(row: FinanceSummary) {
  return Number(row.sales_received_minor) + Number(row.invoice_received_minor) + Number(row.other_revenue_minor);
}
function cashOut(row: FinanceSummary) {
  return Number(row.expenses_minor) + Number(row.sale_refunds_minor) + Number(row.invoice_refunds_minor);
}
function emptySummary(): FinanceSummary {
  return {
    sales_received_minor: 0, invoice_received_minor: 0, other_revenue_minor: 0, expenses_minor: 0,
    sales_payment_count: 0, invoice_payment_count: 0, other_revenue_count: 0, expense_count: 0,
    sale_refunds_minor: 0, sale_refund_count: 0, invoice_refunds_minor: 0, invoice_refund_count: 0,
  };
}
const numberFormat = new Intl.NumberFormat("fr-FR");

export default async function FinancesPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("finances");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("finance.read") || !permissions.has("sales.read")) {
    return <Card><CardContent className="p-6"><Badge variant="outline">Accès limité</Badge><p className="mt-3 text-sm text-muted-foreground">La consultation du financement nécessite les permissions Finance et Ventes. Demandez à l’administrateur de vérifier votre rôle.</p></CardContent></Card>;
  }

  const subscription = await getOrganizationSubscription(context.supabase, context.activeOrganization.id);
  const canCompareLocations = subscription.features["reports.multi_location"] === true && context.locations.length > 1;
  const defaultLocationId = context.activeLocation?.id ?? context.locations[0]?.id ?? "";
  const selectedLocationId = params.location === "all" && canCompareLocations
    ? null
    : context.locations.some((location) => location.id === params.location)
      ? params.location!
      : defaultLocationId || null;
  const selectedLocationName = selectedLocationId
    ? context.locations.find((location) => location.id === selectedLocationId)?.name ?? "Établissement sélectionné"
    : "Tous les établissements accessibles";

  const timezone = context.activeOrganization.timezone || "Africa/Abidjan";
  const today = datePartsInTimezone(timezone);
  const todayISO = `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`;
  const currentMonthStart = `${today.year}-${String(today.month).padStart(2, "0")}-01`;
  const period = ["month", "quarter", "year", "12months", "custom"].includes(params.period ?? "") ? params.period! : "month";
  const quarterStartMonth = Math.floor((today.month - 1) / 3) * 3 + 1;
  const presetFrom = period === "quarter"
    ? `${today.year}-${String(quarterStartMonth).padStart(2, "0")}-01`
    : period === "year" ? `${today.year}-01-01`
    : period === "12months" ? isoDate(new Date(Date.UTC(today.year, today.month - 12, 1)))
    : currentMonthStart;
  const customFrom = params.from ?? currentMonthStart;
  const customTo = params.to ?? todayISO;
  const validCustom = isValidDate(customFrom) && isValidDate(customTo) && customTo >= customFrom
    && Date.parse(customTo) - Date.parse(customFrom) <= 3660 * 86_400_000;
  const from = period === "custom" && validCustom ? customFrom : period === "custom" ? currentMonthStart : presetFrom;
  const to = period === "custom" && validCustom ? customTo : todayISO;

  const summaryResult = await context.supabase.rpc("get_finance_report_summary", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: selectedLocationId,
    p_start_date: from,
    p_end_date: to,
  });
  if (summaryResult.error) throw new Error("Impossible de charger le rapport de financement.");
  const summary = (summaryResult.data?.[0] ?? emptySummary()) as FinanceSummary;
  const receipts = cashIn(summary);
  const expensesTotal = Number(summary.expenses_minor);
  const saleRefundsTotal = Number(summary.sale_refunds_minor);
  const invoiceRefundsTotal = Number(summary.invoice_refunds_minor);
  const refundsTotal = saleRefundsTotal + invoiceRefundsTotal;
  const cashOutTotal = expensesTotal + refundsTotal;
  const net = receipts - cashOutTotal;
  const operations = Number(summary.sales_payment_count) + Number(summary.invoice_payment_count)
    + Number(summary.other_revenue_count) + Number(summary.expense_count)
    + Number(summary.sale_refund_count) + Number(summary.invoice_refund_count);
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  // Six to twelve real intervals are calculated inside the selected period.
  const startMs = Date.parse(from + "T00:00:00.000Z");
  const dayMs = 86_400_000;
  const totalDays = Math.floor((Date.parse(to + "T00:00:00.000Z") - startMs) / dayMs) + 1;
  const bucketCount = Math.min(12, totalDays);
  const trendResults = await Promise.all(Array.from({ length: bucketCount }, async (_, index) => {
    const offsetStart = Math.floor(index * totalDays / bucketCount);
    const offsetEnd = Math.floor((index + 1) * totalDays / bucketCount) - 1;
    const bucketFrom = isoDate(new Date(startMs + offsetStart * dayMs));
    const bucketTo = isoDate(new Date(startMs + offsetEnd * dayMs));
    const result = await context.supabase.rpc("get_finance_report_summary", {
      p_organization_id: context.activeOrganization.id,
      p_location_id: selectedLocationId,
      p_start_date: bucketFrom,
      p_end_date: bucketTo,
    });
    if (result.error || !result.data?.[0]) return null;
    const row = result.data[0] as FinanceSummary;
    const revenue = cashIn(row);
    const expense = cashOut(row);
    return {
      label: bucketFrom === bucketTo ? bucketFrom.slice(8, 10) + "/" + bucketFrom.slice(5, 7)
        : bucketFrom.slice(8, 10) + "/" + bucketFrom.slice(5, 7) + "–" + bucketTo.slice(8, 10) + "/" + bucketTo.slice(5, 7),
      revenue, expenses: expense, net: revenue - expense,
    } satisfies TrendPoint;
  }));
  const trend = trendResults.filter((point): point is TrendPoint => point !== null);
  const trendComplete = trend.length === bucketCount;
  const trendMax = Math.max(1, ...trend.flatMap((point) => [point.revenue, point.expenses]));
  const revenuePath = linePath(trend.map((point) => point.revenue), trendMax);
  const expensePath = linePath(trend.map((point) => point.expenses), trendMax);

  // Forecast: simple average of the last three completed months, never a guaranteed prediction.
  const completedMonthRanges = Array.from({ length: 3 }, (_, index) => {
    const date = new Date(Date.UTC(today.year, today.month - 2 - index, 1));
    const start = isoDate(date);
    const end = isoDate(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)));
    return { start, end };
  }).reverse();
  const forecastResults = await Promise.all(completedMonthRanges.map(({ start, end }) =>
    context.supabase.rpc("get_finance_report_summary", {
      p_organization_id: context.activeOrganization.id, p_location_id: selectedLocationId,
      p_start_date: start, p_end_date: end,
    }),
  ));
  const forecastReady = forecastResults.every((result) => !result.error && Boolean(result.data?.[0]));
  const forecastRows = forecastResults.map((result) => result.data?.[0] as FinanceSummary | undefined);
  const avgMonthlyRevenue = forecastReady ? forecastRows.reduce((sum, row) => sum + cashIn(row!), 0) / 3 : 0;
  const avgMonthlyExpenses = forecastReady ? forecastRows.reduce((sum, row) => sum + cashOut(row!), 0) / 3 : 0;
  const estimatedQuarterNet = (avgMonthlyRevenue - avgMonthlyExpenses) * 3;

  const comparison = canCompareLocations && selectedLocationId === null
    ? await Promise.all(context.locations.map(async (location) => {
        const result = await context.supabase.rpc("get_finance_report_summary", {
          p_organization_id: context.activeOrganization.id, p_location_id: location.id,
          p_start_date: from, p_end_date: to,
        });
        const row = !result.error && result.data?.[0] ? result.data[0] as FinanceSummary : null;
        return row ? { id: location.id, name: location.name, revenue: cashIn(row), expenses: cashOut(row), net: cashIn(row) - cashOut(row) } : null;
      }))
    : [];
  const comparisonRows = comparison.filter((row): row is NonNullable<typeof row> => row !== null);

  const refundStart = startOfDayUtc(from, timezone);
  const refundEndExclusive = startOfDayUtc(addIsoDays(to, 1), timezone);
  const [expenseResult, revenueResult, refundResult] = selectedLocationId
    ? await Promise.all([
        context.supabase.from("expenses").select("id, category, description, vendor, amount_minor, currency, expense_date")
          .eq("organization_id", context.activeOrganization.id).eq("location_id", selectedLocationId)
          .gte("expense_date", from).lte("expense_date", to).order("expense_date", { ascending: false }).limit(100),
        context.supabase.from("other_revenues").select("id, category, description, source, amount_minor, currency, revenue_date")
          .eq("organization_id", context.activeOrganization.id).eq("location_id", selectedLocationId)
          .gte("revenue_date", from).lte("revenue_date", to).order("revenue_date", { ascending: false }).limit(100),
        context.supabase.from("invoice_refunds").select("id, amount_minor, refunded_at, reference").eq("organization_id", context.activeOrganization.id).eq("location_id", selectedLocationId)
          .gte("refunded_at", refundStart).lt("refunded_at", refundEndExclusive).order("refunded_at", { ascending: false }).limit(100),
      ])
    : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  if (expenseResult.error || revenueResult.error || refundResult.error) {
    throw new Error("Impossible de charger les mouvements financiers récents.");
  }
  const saleReturnResult = selectedLocationId && permissions.has("finances.read")
    ? await context.supabase.from("sale_returns")
        .select("id, return_number, refund_amount_minor, refund_method, refund_reference, created_at")
        .eq("organization_id", context.activeOrganization.id).eq("location_id", selectedLocationId)
        .gt("refund_amount_minor", 0).gte("created_at", refundStart).lt("created_at", refundEndExclusive)
        .order("created_at", { ascending: false }).limit(100)
    : { data: [], error: null };
  if (saleReturnResult.error) throw new Error("Impossible de charger les remboursements des ventes.");
  const expenseRows = expenseResult.data ?? [];
  const revenueRows = revenueResult.data ?? [];
  const refundRows = refundResult.data ?? [];
  const saleReturnRows = saleReturnResult.data ?? [];
  const categoryTotals = new Map<string, number>();
  for (const item of expenseRows) categoryTotals.set(item.category, (categoryTotals.get(item.category) ?? 0) + Number(item.amount_minor));
  const expenseCategories = [...categoryTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const categoryMax = Math.max(1, ...expenseCategories.map(([, amount]) => amount));
  const recentMovements = [
    ...expenseRows.map((item) => ({ id: item.id, date: item.expense_date, label: item.description, category: item.category, amount: Number(item.amount_minor), positive: false })),
    ...revenueRows.map((item) => ({ id: item.id, date: item.revenue_date, label: item.description, category: item.category, amount: Number(item.amount_minor), positive: true })),
    ...refundRows.map((item) => ({ id: item.id, date: item.refunded_at, label: "Remboursement de facture" + (item.reference ? " · " + item.reference : ""), category: "Avoir / remboursement", amount: Number(item.amount_minor), positive: false })),
    ...saleReturnRows.map((item) => ({ id: item.id, date: item.created_at, label: "Remboursement de vente · " + item.return_number, category: "Retour de vente", amount: Number(item.refund_amount_minor), positive: false })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  const periodDateFormatter = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", dateStyle: "medium" });
  const periodLabel = periodDateFormatter.format(new Date(from + "T00:00:00.000Z"))
    + " → " + periodDateFormatter.format(new Date(to + "T00:00:00.000Z"));

  return (
    <div className="space-y-6">
      <PageHeader title="Financement" description={`Pilotage financier · ${selectedLocationName}`} badge={<Badge variant="info">Données réelles</Badge>}
        actions={<div className="flex flex-wrap gap-2">
          <Link href="/expenses" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent"><ArrowDownRight className="size-4" /> Ajouter une dépense</Link>
          <Link href="/revenues" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"><ArrowUpRight className="size-4" /> Ajouter un revenu</Link>
        </div>} />

      <Card>
        <CardHeader><CardTitle className="text-base">Filtres du tableau de financement</CardTitle><CardDescription>Les indicateurs, tendances et comparaisons utilisent la période et les établissements sélectionnés.</CardDescription></CardHeader>
        <CardContent>
          <form action="/finances" method="get" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className="grid gap-1.5 text-sm font-medium">Période
              <select name="period" defaultValue={period} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="month">Ce mois</option><option value="quarter">Ce trimestre</option><option value="year">Cette année</option><option value="12months">12 derniers mois</option><option value="custom">Personnalisée</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Du
              <input type="date" name="from" defaultValue={period === "custom" ? from : undefined} className="h-10 rounded-md border border-input bg-background px-3 text-sm" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Au
              <input type="date" name="to" defaultValue={period === "custom" ? to : undefined} className="h-10 rounded-md border border-input bg-background px-3 text-sm" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Établissement
              <select name="location" defaultValue={selectedLocationId ?? "all"} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                {canCompareLocations ? <option value="all">Tous les établissements</option> : null}
                {context.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </label>
            <div className="flex items-end"><button type="submit" className="h-10 w-full rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">Appliquer les filtres</button></div>
          </form>
          {period === "custom" && !validCustom ? <p className="mt-2 text-xs text-destructive">La période personnalisée est invalide. Une période par défaut est affichée.</p> : null}
          {!canCompareLocations && context.locations.length > 1 ? <p className="mt-2 text-xs text-muted-foreground">La comparaison multi-établissements est disponible avec une formule qui inclut cette fonctionnalité.</p> : null}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground"><CalendarDays className="size-4" /> {periodLabel}</span>
        <span className="text-xs text-muted-foreground">{numberFormat.format(operations)} mouvement(s) comptabilisé(s)</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="p-5"><div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Revenus encaissés</p><span className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-600"><TrendingUp className="size-5" /></span></div><p className="mt-3 text-2xl font-semibold tabular-nums">{formatMoney(receipts, currency)}</p><p className="mt-1 text-xs text-muted-foreground">Ventes, factures et autres revenus réellement encaissés.</p></CardContent></Card>
        <Card><CardContent className="p-5"><div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Dépenses</p><span className="rounded-lg bg-rose-500/10 p-2.5 text-rose-600"><TrendingDown className="size-5" /></span></div><p className="mt-3 text-2xl font-semibold tabular-nums">{formatMoney(expensesTotal, currency)}</p><p className="mt-1 text-xs text-muted-foreground">{Number(summary.expense_count)} dépense(s) enregistrée(s).</p></CardContent></Card>
        <Card><CardContent className="p-5"><div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Solde net de trésorerie</p><span className="rounded-lg bg-primary/10 p-2.5 text-primary"><Wallet className="size-5" /></span></div><p className="mt-3 text-2xl font-semibold tabular-nums">{formatMoney(net, currency)}</p><p className="mt-1 text-xs text-muted-foreground">Encaissements moins dépenses et remboursements.</p></CardContent></Card>
        <Card><CardContent className="p-5"><div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Remboursements</p><span className="rounded-lg bg-rose-500/10 p-2.5 text-rose-600"><ArrowDownRight className="size-5" /></span></div><p className="mt-3 text-2xl font-semibold tabular-nums">{formatMoney(refundsTotal, currency)}</p><p className="mt-1 text-xs text-muted-foreground">{Number(summary.sale_refund_count) + Number(summary.invoice_refund_count)} remboursement(s) de ventes et factures.</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle className="text-base">Évolution des revenus et sorties</CardTitle><CardDescription>Courbe calculée à partir des encaissements, dépenses et remboursements réellement enregistrés.</CardDescription></div><Badge variant="outline">{trend.length} périodes</Badge></div></CardHeader>
        <CardContent className="space-y-4">
          {trendComplete && trend.length ? <>
            <div className="flex flex-wrap gap-4 text-xs"><span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: "var(--chart-1)" }} /> Revenus encaissés</span><span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: "var(--chart-5)" }} /> Sorties (dépenses + remboursements)</span></div>
            <div className="overflow-hidden"><svg viewBox="0 0 720 220" role="img" aria-label="Courbe des revenus et dépenses sur la période sélectionnée" className="h-auto w-full">
              {[45, 90, 135, 180].map((y) => <line key={y} x1="24" x2="696" y1={y} y2={y} stroke="currentColor" opacity=".10" strokeDasharray="4 5" />)}
              <path d={revenuePath} fill="none" stroke="var(--chart-1)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /><path d={expensePath} fill="none" stroke="var(--chart-5)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              {trend.map((point, index) => { const x = 24 + index * 672 / Math.max(trend.length - 1, 1); const y1 = 190 - point.revenue / trendMax * 154; const y2 = 190 - point.expenses / trendMax * 154; return <g key={`${point.label}-${index}`}><circle cx={x} cy={y1} r="3.5" fill="var(--chart-1)" /><circle cx={x} cy={y2} r="3.5" fill="var(--chart-5)" /><text x={x} y="214" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".65">{point.label}</text></g>; })}
            </svg></div>
          </> : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">La courbe n’est pas disponible pour toutes les périodes demandées. Les données manquantes ne sont pas inventées.</p>}
          <div className="grid gap-3 border-t pt-4 sm:grid-cols-3">
            <div><p className="text-xs text-muted-foreground">Revenus sur la période</p><p className="mt-1 font-semibold tabular-nums">{formatMoney(trend.reduce((sum, point) => sum + point.revenue, 0), currency)}</p></div>
            <div><p className="text-xs text-muted-foreground">Sorties sur la période</p><p className="mt-1 font-semibold tabular-nums">{formatMoney(trend.reduce((sum, point) => sum + point.expenses, 0), currency)}</p></div>
            <div><p className="text-xs text-muted-foreground">Solde net cumulé</p><p className="mt-1 font-semibold tabular-nums">{formatMoney(trend.reduce((sum, point) => sum + point.net, 0), currency)}</p></div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardHeader><CardTitle className="text-base">Répartition des dépenses</CardTitle><CardDescription>Catégories principales sur la période filtrée.</CardDescription></CardHeader><CardContent className="space-y-4">
          {selectedLocationId ? expenseCategories.length ? expenseCategories.map(([category, amount]) => <div key={category} className="space-y-1.5"><div className="flex items-center justify-between gap-3 text-sm"><span className="truncate font-medium">{category}</span><span className="shrink-0 tabular-nums text-muted-foreground">{formatMoney(amount, currency)}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${amount / categoryMax * 100}%` }} /></div></div>) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Aucune dépense détaillée pour cette période.</p> : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Choisissez un établissement précis pour afficher le détail des catégories.</p>}
          <p className="border-t pt-3 text-xs text-muted-foreground">Classement établi à partir des dépenses réellement enregistrées.</p>
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Analyse et vigilance</CardTitle><CardDescription>Indicateurs de lecture de votre trésorerie.</CardDescription></CardHeader><CardContent className="space-y-3">
          <div className="rounded-lg border p-4"><div className="flex items-center gap-2 text-sm font-medium"><BarChart3 className="size-4 text-primary" /> Couverture des sorties</div><p className="mt-2 text-xl font-semibold tabular-nums">{cashOutTotal > 0 ? `${(receipts / cashOutTotal * 100).toFixed(0)} %` : receipts > 0 ? "Sans dépense" : "—"}</p><p className="mt-1 text-xs text-muted-foreground">Encaissements rapportés aux dépenses et remboursements de la période.</p></div>
          <div className="rounded-lg border p-4"><div className="flex items-center gap-2 text-sm font-medium"><CircleDollarSign className="size-4 text-primary" /> Taux de trésorerie nette</div><p className="mt-2 text-xl font-semibold tabular-nums">{receipts > 0 ? `${(net / receipts * 100).toFixed(1)} %` : "—"}</p><p className="mt-1 text-xs text-muted-foreground">Solde net rapporté aux encaissements ; ce n’est pas une marge comptable.</p></div>
        </CardContent></Card>
      </div>

      {comparisonRows.length ? <Card><CardHeader><CardTitle className="text-base">Comparaison des établissements</CardTitle><CardDescription>Résultats sur la même période et uniquement pour les sites accessibles à votre compte.</CardDescription></CardHeader><CardContent><div className="df-table-scroll overflow-x-auto rounded-lg border" role="region" aria-label="Comparaison financière des établissements" tabIndex={0}><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Établissement</th><th className="px-4 py-3 text-right font-medium">Revenus</th><th className="px-4 py-3 text-right font-medium">Sorties</th><th className="px-4 py-3 text-right font-medium">Solde net</th></tr></thead><tbody className="divide-y">{comparisonRows.map((row) => <tr key={row.id}><td className="px-4 py-3 font-medium">{row.name}</td><td className="px-4 py-3 text-right tabular-nums">{formatMoney(row.revenue, currency)}</td><td className="px-4 py-3 text-right tabular-nums">{formatMoney(row.expenses, currency)}</td><td className={`px-4 py-3 text-right font-semibold tabular-nums ${row.net >= 0 ? "text-emerald-600" : "text-destructive"}`}>{formatMoney(row.net, currency)}</td></tr>)}</tbody></table></div></CardContent></Card> : null}

      <Card><CardHeader><div className="flex items-center justify-between gap-3"><div><CardTitle className="text-base">Projection indicative de trésorerie</CardTitle><CardDescription>Estimation simple basée sur la moyenne des trois derniers mois complets.</CardDescription></div><Badge variant="outline">Estimation</Badge></div></CardHeader><CardContent>
        {forecastReady ? <div className="grid gap-4 sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Revenus mensuels moyens</p><p className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(avgMonthlyRevenue, currency)}</p></div><div><p className="text-xs text-muted-foreground">Sorties mensuelles moyennes</p><p className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(avgMonthlyExpenses, currency)}</p></div><div><p className="text-xs text-muted-foreground">Solde net indicatif sur 3 mois</p><p className={`mt-1 text-lg font-semibold tabular-nums ${estimatedQuarterNet >= 0 ? "text-emerald-600" : "text-destructive"}`}>{formatMoney(estimatedQuarterNet, currency)}</p></div></div> : <p className="text-sm text-muted-foreground">Projection indisponible : les trois mois historiques ne sont pas tous accessibles.</p>}
        <p className="mt-3 text-xs text-muted-foreground">Cette projection prolonge une moyenne historique constante. Elle ne tient pas compte des événements futurs, des factures à venir ni des variations saisonnières et ne constitue pas une prévision garantie.</p>
      </CardContent></Card>

      <Card><CardHeader><div className="flex items-center justify-between gap-3"><div><CardTitle className="text-base">Derniers mouvements</CardTitle><CardDescription>Dépenses, remboursements et autres revenus sur la période sélectionnée.</CardDescription></div><Badge variant="outline">{recentMovements.length} affiché(s)</Badge></div></CardHeader><CardContent>
        {selectedLocationId ? recentMovements.length ? <div className="divide-y">{recentMovements.map((item) => <div key={item.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.label}</p><p className="mt-0.5 text-xs text-muted-foreground">{item.category} · {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(item.date + "T12:00:00"))}</p></div><span className={`shrink-0 text-sm font-semibold tabular-nums ${item.positive ? "text-emerald-600" : "text-rose-600"}`}>{item.positive ? "+" : "−"}{formatMoney(item.amount, currency)}</span></div>)}</div> : <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun mouvement détaillé pour cette période.</div> : <p className="text-sm text-muted-foreground">Sélectionnez un établissement pour consulter les opérations individuelles. La vue globale conserve uniquement les totaux autorisés.</p>}
      </CardContent></Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/expenses" className="group rounded-xl border bg-card p-5 transition-colors hover:bg-muted/30"><div className="flex items-center justify-between"><span className="flex items-center gap-2 font-semibold"><Receipt className="size-4 text-primary" /> Registre des dépenses</span><ArrowUpRight className="size-4 text-muted-foreground" /></div><p className="mt-2 text-sm text-muted-foreground">Consulter l’historique complet, ajouter une dépense et retrouver les justificatifs.</p></Link>
        <Link href="/revenues" className="group rounded-xl border bg-card p-5 transition-colors hover:bg-muted/30"><div className="flex items-center justify-between"><span className="flex items-center gap-2 font-semibold"><FileText className="size-4 text-primary" /> Registre des autres revenus</span><ArrowUpRight className="size-4 text-muted-foreground" /></div><p className="mt-2 text-sm text-muted-foreground">Consulter les entrées hors ventes et enregistrer un revenu complémentaire.</p></Link>
      </div>
      <p className="text-xs text-muted-foreground">Le solde affiché correspond aux encaissements moins les dépenses et remboursements enregistrés. Ce n’est pas un bénéfice comptable ; les factures impayées ne sont pas considérées comme encaissées.</p>
    </div>
  );
}
