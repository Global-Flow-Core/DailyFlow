import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, ChartNoAxesCombined, CircleDollarSign, FileText, Landmark, Receipt, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Financement" };

type FinanceSummary = {
  sales_received_minor: number | string;
  invoice_received_minor: number | string;
  other_revenue_minor: number | string;
  expenses_minor: number | string;
  sales_payment_count: number | string;
  invoice_payment_count: number | string;
  other_revenue_count: number | string;
  expense_count: number | string;
};

type TrendPoint = { label: string; revenue: number; expenses: number; net: number };

function datePartsInTimezone(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day) };
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function linePath(values: number[], max: number) {
  if (!values.length) return "";
  const width = 720;
  const height = 190;
  return values.map((value, index) => {
    const x = 24 + (index * (width - 48)) / Math.max(values.length - 1, 1);
    const y = height - 18 - (value / max) * (height - 36);
    return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
}

const numberFormat = new Intl.NumberFormat("fr-FR");

export default async function FinancesPage() {
  await requireModuleReadPermission("finances");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase, context.activeOrganization.id, context.user.id,
  );

  if (!permissions.has("finance.read") || !permissions.has("sales.read")) {
    return (
      <Card><CardContent className="p-6">
        <Badge variant="outline">Accès limité</Badge>
        <p className="mt-3 text-sm text-muted-foreground">
          La consultation du financement nécessite les permissions Finance et Ventes.
          Demandez à l’administrateur de vérifier votre rôle.
        </p>
      </CardContent></Card>
    );
  }

  const timezone = context.activeOrganization.timezone;
  const today = datePartsInTimezone(timezone);
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const currentMonthStart = `${today.year}-${String(today.month).padStart(2, "0")}-01`;
  const todayISO = `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`;

  // 12 périodes mensuelles calculées par le RPC financier protégé, sans lire les colonnes sensibles.
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(today.year, today.month - 1 - (11 - index), 1));
    const start = isoDate(date);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    const end = date.getUTCFullYear() === today.year && date.getUTCMonth() + 1 === today.month
      ? todayISO
      : isoDate(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), lastDay)));
    return {
      start, end,
      label: new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "short" }).format(date).replace(".", ""),
    };
  });

  const trendResults = await Promise.all(months.map(({ start, end }) =>
    context.supabase.rpc("get_finance_report_summary", {
      p_organization_id: context.activeOrganization.id,
      p_location_id: context.activeLocation?.id ?? null,
      p_start_date: start,
      p_end_date: end,
    }),
  ));

  const trend: TrendPoint[] = trendResults.map((result, index) => {
    const row = !result.error && result.data?.[0] ? result.data[0] as FinanceSummary : null;
    const revenue = row
      ? Number(row.sales_received_minor) + Number(row.invoice_received_minor) + Number(row.other_revenue_minor)
      : 0;
    const expenses = row ? Number(row.expenses_minor) : 0;
    return { label: months[index].label, revenue, expenses, net: revenue - expenses };
  });

  const current = trend[trend.length - 1];
  const previous = trend[trend.length - 2];
  const allTrendLoaded = trendResults.every((result) => !result.error && Boolean(result.data?.[0]));
  const currentPeriod = trendResults[trendResults.length - 1];
  const summary = !currentPeriod.error && currentPeriod.data?.[0]
    ? currentPeriod.data[0] as FinanceSummary : null;
  const receipts = current.revenue;
  const expensesTotal = current.expenses;
  const net = current.net;
  const operations = summary
    ? Number(summary.sales_payment_count) + Number(summary.invoice_payment_count)
      + Number(summary.other_revenue_count) + Number(summary.expense_count)
    : 0;
  const trendMax = Math.max(1, ...trend.flatMap((point) => [point.revenue, point.expenses]));
  const revenuePath = linePath(trend.map((point) => point.revenue), trendMax);
  const expensePath = linePath(trend.map((point) => point.expenses), trendMax);
  const revenueDelta = previous?.revenue ? ((current.revenue - previous.revenue) / previous.revenue) * 100 : null;
  const expenseDelta = previous?.expenses ? ((current.expenses - previous.expenses) / previous.expenses) * 100 : null;

  const [expenseResult, revenueResult] = context.activeLocation
    ? await Promise.all([
        context.supabase.from("expenses")
          .select("id, category, description, vendor, amount_minor, currency, expense_date")
          .eq("organization_id", context.activeOrganization.id)
          .eq("location_id", context.activeLocation.id)
          .gte("expense_date", currentMonthStart).lte("expense_date", todayISO)
          .order("expense_date", { ascending: false }).limit(100),
        context.supabase.from("other_revenues")
          .select("id, category, description, source, amount_minor, currency, revenue_date")
          .eq("organization_id", context.activeOrganization.id)
          .eq("location_id", context.activeLocation.id)
          .gte("revenue_date", currentMonthStart).lte("revenue_date", todayISO)
          .order("revenue_date", { ascending: false }).limit(100),
      ])
    : [ { data: [], error: null }, { data: [], error: null } ];

  const expenseRows = expenseResult.data ?? [];
  const revenueRows = revenueResult.data ?? [];
  const categoryTotals = new Map<string, number>();
  for (const item of expenseRows) {
    categoryTotals.set(item.category, (categoryTotals.get(item.category) ?? 0) + Number(item.amount_minor));
  }
  const expenseCategories = [...categoryTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const categoryMax = Math.max(1, ...expenseCategories.map(([, amount]) => amount));
  const recentMovements = [
    ...expenseRows.map((item) => ({
      id: item.id, date: item.expense_date, label: item.description, category: item.category,
      amount: Number(item.amount_minor), positive: false,
    })),
    ...revenueRows.map((item) => ({
      id: item.id, date: item.revenue_date, label: item.description, category: item.category,
      amount: Number(item.amount_minor), positive: true,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  const periodLabel = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone, month: "long", year: "numeric",
  }).format(new Date());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financement"
        description={context.activeLocation
          ? `Pilotage financier de ${context.activeLocation.name}`
          : "Vue financière de tous vos établissements accessibles."}
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/expenses" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">
              <ArrowDownRight className="size-4" /> Ajouter une dépense
            </Link>
            <Link href="/revenues" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              <ArrowUpRight className="size-4" /> Ajouter un revenu
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground"><CalendarDays className="size-4" /> Période analysée : {periodLabel}</span>
        <span className="text-xs text-muted-foreground">{operations} mouvement(s) enregistré(s) ce mois-ci</span>
      </div>

      {summary ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card><CardContent className="p-5">
              <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Revenus encaissés</p><span className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-600"><TrendingUp className="size-5" /></span></div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{formatMoney(receipts, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Ventes, factures et autres revenus</p>
              {revenueDelta !== null ? <p className={`mt-2 text-xs font-medium ${revenueDelta >= 0 ? "text-emerald-600" : "text-destructive"}`}>{revenueDelta >= 0 ? "+" : ""}{revenueDelta.toFixed(1)} % vs mois précédent</p> : null}
            </CardContent></Card>
            <Card><CardContent className="p-5">
              <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Dépenses engagées</p><span className="rounded-lg bg-rose-500/10 p-2.5 text-rose-600"><TrendingDown className="size-5" /></span></div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{formatMoney(expensesTotal, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{Number(summary.expense_count)} dépense(s) enregistrée(s)</p>
              {expenseDelta !== null ? <p className={`mt-2 text-xs font-medium ${expenseDelta <= 0 ? "text-emerald-600" : "text-destructive"}`}>{expenseDelta >= 0 ? "+" : ""}{expenseDelta.toFixed(1)} % vs mois précédent</p> : null}
            </CardContent></Card>
            <Card><CardContent className="p-5">
              <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Solde net de trésorerie</p><span className="rounded-lg bg-primary/10 p-2.5 text-primary"><Wallet className="size-5" /></span></div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{formatMoney(net, currency)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Encaissements moins dépenses</p>
            </CardContent></Card>
            <Card><CardContent className="p-5">
              <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Mouvements financiers</p><span className="rounded-lg bg-secondary p-2.5 text-primary"><ChartNoAxesCombined className="size-5" /></span></div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{numberFormat.format(operations)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Opérations prises en compte ce mois</p>
            </CardContent></Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><CardTitle className="text-base">Tendance financière</CardTitle><CardDescription>Évolution mensuelle des encaissements et des dépenses sur 12 mois.</CardDescription></div>
                <Badge variant="outline">12 mois</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {allTrendLoaded ? (
                <>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-emerald-500" /> Revenus encaissés</span>
                    <span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-rose-500" /> Dépenses</span>
                  </div>
                  <div className="overflow-hidden">
                    <svg viewBox="0 0 720 220" role="img" aria-label="Courbe des revenus et dépenses sur les douze derniers mois" className="h-auto w-full">
                      {[45, 90, 135, 180].map((y) => <line key={y} x1="24" x2="696" y1={y} y2={y} stroke="currentColor" opacity=".10" strokeDasharray="4 5" />)}
                      <path d={revenuePath} fill="none" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                      <path d={expensePath} fill="none" stroke="#f43f5e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                      {trend.map((point, index) => {
                        const x = 24 + (index * 672) / 11;
                        const y1 = 190 - (point.revenue / trendMax) * 154;
                        const y2 = 190 - (point.expenses / trendMax) * 154;
                        return <g key={`${point.label}-${index}`}><circle cx={x} cy={y1} r="3.5" fill="#10b981" /><circle cx={x} cy={y2} r="3.5" fill="#f43f5e" /></g>;
                      })}
                      {trend.map((point, index) => <text key={`label-${index}`} x={24 + (index * 672) / 11} y="214" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".65">{point.label}</text>)}
                    </svg>
                  </div>
                  <div className="grid gap-3 border-t pt-4 sm:grid-cols-3">
                    <div><p className="text-xs text-muted-foreground">Revenus sur 12 mois</p><p className="mt-1 font-semibold tabular-nums">{formatMoney(trend.reduce((sum, point) => sum + point.revenue, 0), currency)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Dépenses sur 12 mois</p><p className="mt-1 font-semibold tabular-nums">{formatMoney(trend.reduce((sum, point) => sum + point.expenses, 0), currency)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Solde net cumulé</p><p className="mt-1 font-semibold tabular-nums">{formatMoney(trend.reduce((sum, point) => sum + point.net, 0), currency)}</p></div>
                  </div>
                </>
              ) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">L’historique de tendance n’est pas entièrement disponible. Les données manquantes ne sont pas estimées.</p>}
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Répartition des dépenses</CardTitle><CardDescription>Principales catégories du mois en cours, établissement sélectionné.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {expenseCategories.length ? expenseCategories.map(([category, amount]) => (
                  <div key={category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-sm"><span className="truncate font-medium">{category}</span><span className="shrink-0 tabular-nums text-muted-foreground">{formatMoney(amount, currency)}</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(amount / categoryMax) * 100}%` }} /></div>
                  </div>
                )) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Aucune dépense détaillée pour ce mois.</p>}
                <p className="border-t pt-3 text-xs text-muted-foreground">Classement calculé à partir des dépenses réelles enregistrées.</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Analyse et vigilance</CardTitle><CardDescription>Indicateurs simples pour suivre la santé financière.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg border p-4"><div className="flex items-center gap-2 text-sm font-medium"><BarChart3 className="size-4 text-primary" /> Couverture des dépenses</div><p className="mt-2 text-xl font-semibold tabular-nums">{expensesTotal > 0 ? `${((receipts / expensesTotal) * 100).toFixed(0)} %` : receipts > 0 ? "Sans dépense" : "—"}</p><p className="mt-1 text-xs text-muted-foreground">Part des dépenses couverte par les encaissements de la période.</p></div>
                <div className="rounded-lg border p-4"><div className="flex items-center gap-2 text-sm font-medium"><CircleDollarSign className="size-4 text-primary" /> Marge de trésorerie</div><p className="mt-2 text-xl font-semibold tabular-nums">{receipts > 0 ? `${((net / receipts) * 100).toFixed(1)} %` : "—"}</p><p className="mt-1 text-xs text-muted-foreground">Solde net rapporté aux encaissements, ce n’est pas une marge comptable.</p></div>
                <p className="text-xs text-muted-foreground">Les tendances décrivent les mouvements enregistrés ; elles ne constituent pas une prévision automatique.</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><div className="flex items-center justify-between gap-3"><div><CardTitle className="text-base">Derniers mouvements</CardTitle><CardDescription>Dépenses et autres revenus enregistrés ce mois-ci.</CardDescription></div><Badge variant="outline">{recentMovements.length} affiché(s)</Badge></div></CardHeader>
            <CardContent>
              {recentMovements.length ? <div className="divide-y">{recentMovements.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{item.label}</p><p className="mt-0.5 text-xs text-muted-foreground">{item.category} · {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(item.date + "T12:00:00"))}</p></div>
                  <span className={`shrink-0 text-sm font-semibold tabular-nums ${item.positive ? "text-emerald-600" : "text-rose-600"}`}>{item.positive ? "+" : "−"}{formatMoney(item.amount, currency)}</span>
                </div>
              ))}</div> : <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun mouvement détaillé enregistré ce mois-ci.</div>}
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Link href="/expenses" className="group rounded-xl border bg-card p-5 transition-colors hover:bg-muted/30">
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 font-semibold"><Receipt className="size-4 text-primary" /> Registre des dépenses</span><ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></div>
              <p className="mt-2 text-sm text-muted-foreground">Consulter l’historique complet, ajouter une dépense et retrouver les justificatifs.</p>
            </Link>
            <Link href="/revenues" className="group rounded-xl border bg-card p-5 transition-colors hover:bg-muted/30">
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 font-semibold"><FileText className="size-4 text-primary" /> Registre des autres revenus</span><ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></div>
              <p className="mt-2 text-sm text-muted-foreground">Consulter les entrées hors ventes et enregistrer un revenu complémentaire.</p>
            </Link>
          </div>
        </>
      ) : <Card><CardContent className="flex min-h-40 flex-col items-center justify-center p-6 text-center">
        <Landmark className="mb-3 size-6 text-muted-foreground" /><p className="text-sm font-medium">Rapport de financement indisponible</p>
        <p className="mt-1 max-w-lg text-xs text-muted-foreground">Aucun chiffre estimé n’est affiché. Vérifiez les permissions Finance et Ventes, puis réessayez.</p>
      </CardContent></Card>}

      <p className="text-xs text-muted-foreground">Le solde présenté correspond aux encaissements moins les dépenses enregistrées. Ce n’est pas un bénéfice comptable ; les factures impayées ne sont pas considérées comme encaissées.</p>
    </div>
  );
}
