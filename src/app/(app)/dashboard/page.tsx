import type { Metadata } from "next";
import Link from "next/link";
import { Activity, ArrowUpRight, CalendarDays, CircleDollarSign, Clock3, Landmark, TrendingDown, TrendingUp, Users, ShoppingCart, Package, Wallet, FileText, BriefcaseBusiness } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { FinanceAnalytics } from "@/components/reports/finance-analytics";
import { BusinessContextCard } from "@/components/dashboard/business-context-card";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { formatMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from "@/lib/money";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getUserOrganizationRole } from "@/lib/organizations";
import { MODULES, moduleHref, moduleReadPermission } from "@/config/modules";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Tableau de bord" };

type FinanceSummary = {
  sales_received_minor: number;
  invoice_received_minor: number;
  other_revenue_minor: number;
  expenses_minor: number;
  sales_payment_count: number;
  invoice_payment_count: number;
  other_revenue_count: number;
  expense_count: number;
};

function datePartsInTimezone(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: values.year, month: values.month, day: values.day };
}

function widgetOrder(id: string, order: string[]) { const index = order.indexOf(id); return index < 0 ? 100 : index; }

function safeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && item.length <= 64))].slice(0, 50);
}

function money(minor: number, currency: string) {
  const safeCurrency = SUPPORTED_CURRENCIES.includes(currency as CurrencyCode)
    ? currency as CurrencyCode
    : "XOF";
  return formatMoney(minor, safeCurrency);
}

export default async function DashboardPage() {
  await requireModuleReadPermission("dashboard");
  const context = await getActiveBusinessContext();
  const [permissions, preferencesResult] = await Promise.all([
    getUserPermissionCodes(
      context.supabase,
      context.activeOrganization.id,
      context.user.id,
    ),
    context.supabase.from("user_interface_preferences")
      .select("dashboard_widget_order, dashboard_hidden_widgets, dashboard_shortcuts")
      .eq("user_id", context.user.id)
      .maybeSingle(),
  ]);
  const dashboardPreferences = preferencesResult.data;
  const canSeeFinancialDashboard = permissions.has("finances.read") && permissions.has("sales.read");
  const allowedWidgets = canSeeFinancialDashboard
    ? ["context", "kpis", "analytics", "finance_details", "shortcuts"]
    : ["context", "operations", "shortcuts"];
  const storedOrder = safeStringList(dashboardPreferences?.dashboard_widget_order);
  const dashboardOrder = [
    ...storedOrder.filter((id) => allowedWidgets.includes(id)),
    ...allowedWidgets.filter((id) => !storedOrder.includes(id)),
  ];
  const dashboardHidden = safeStringList(dashboardPreferences?.dashboard_hidden_widgets)
    .filter((id) => allowedWidgets.includes(id));
  const storedShortcuts = dashboardPreferences?.dashboard_shortcuts;
  const selectedShortcuts = Array.isArray(storedShortcuts) ? new Set(safeStringList(storedShortcuts)) : null;
  const shortcutModules = MODULES.filter((module) =>
    module.slug !== "dashboard" &&
    permissions.has(moduleReadPermission(module.slug)) &&
    (selectedShortcuts === null || selectedShortcuts.has(module.slug)),
  );

  // The activity feed relies on activity_events RLS: each member only sees
  // events for modules and locations they are authorized to access.
  const [{ data: recentActivity }, organizationRole] = await Promise.all([
    context.supabase
      .from("activity_events")
      .select("id, summary, visibility, details, created_at, location_id, entity_type")
      .eq("organization_id", context.activeOrganization.id)
      .order("created_at", { ascending: false })
      .limit(8),
    getUserOrganizationRole(context.supabase, context.activeOrganization.id, context.user.id),
  ]);
  const canOpenFullHistory = organizationRole === "owner" || organizationRole === "admin";
  const currencyForActivity = context.activeOrganization.base_currency;
  const activityVisibilityLabels: Record<string, string> = {
    management: "Gestion", finance: "Finances", sales: "Ventes",
    inventory: "Stocks", hr: "Ressources humaines",
  };
  const activityFeed = (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b bg-muted/20">
        <div>
          <CardTitle className="flex items-center gap-2 text-base"><Clock3 className="size-4 text-primary" />Historique de l’entreprise</CardTitle>
          <CardDescription>Chaque nouvelle opération apparaît ici automatiquement.</CardDescription>
        </div>
        {canOpenFullHistory ? <Link href="/members/activity" className="shrink-0 text-xs font-semibold text-primary hover:underline">Tout voir</Link> : null}
      </CardHeader>
      <CardContent className="p-3 sm:p-4">
        {(recentActivity ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">Aucune activité récente à afficher pour votre profil.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {(recentActivity ?? []).map((event) => {
              const eventDetails = event.details && typeof event.details === "object" && !Array.isArray(event.details)
                ? event.details as Record<string, unknown>
                : {};
              const eventAmount = Number(eventDetails.amount_minor);
              const eventCurrency = typeof eventDetails.currency === "string" ? eventDetails.currency : currencyForActivity;
              const formattedEventAmount = Number.isFinite(eventAmount)
                ? money(eventAmount, eventCurrency)
                : null;
              const Icon = event.visibility === "hr" || event.entity_type === "organization_members" || event.entity_type === "employees"
                ? Users
                : event.visibility === "sales" ? ShoppingCart
                : event.visibility === "inventory" ? Package
                : event.visibility === "finance" ? Wallet
                : event.entity_type === "invoices" || event.entity_type === "quotes" ? FileText
                : BriefcaseBusiness;
              const eventAccent = event.visibility === "sales" ? "var(--chart-2)"
                : event.visibility === "inventory" ? "var(--chart-4)"
                : event.visibility === "finance" ? "var(--chart-5)"
                : event.visibility === "hr" ? "var(--chart-3)"
                : "var(--primary)";
              const eventDate = new Date(event.created_at);
              const eventDateLabel = new Intl.DateTimeFormat("fr-FR", {
                timeZone: context.activeOrganization.timezone,
                dateStyle: "medium",
              }).format(eventDate);
              const eventTimeLabel = new Intl.DateTimeFormat("fr-FR", {
                timeZone: context.activeOrganization.timezone,
                hour: "2-digit",
                minute: "2-digit",
              }).format(eventDate);
              return (
                <article key={event.id} className="group flex min-w-0 items-start gap-3 rounded-xl border border-border/70 bg-gradient-to-br from-card to-muted/20 p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset transition-transform duration-200 group-hover:scale-105" style={{ color: eventAccent, backgroundColor: `color-mix(in oklch, ${eventAccent} 12%, transparent)`, borderColor: `color-mix(in oklch, ${eventAccent} 22%, transparent)` }}>
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                      <p className="text-sm font-semibold leading-5">{event.summary}</p>
                      {formattedEventAmount ? <span className="shrink-0 text-xs font-semibold tabular-nums">{formattedEventAmount}</span> : null}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="text-[10px]">{activityVisibilityLabels[event.visibility] ?? event.visibility}</Badge>
                      {typeof eventDetails.old_role === "string" && typeof eventDetails.new_role === "string"
                        ? <span className="text-xs text-muted-foreground">{eventDetails.old_role} → {eventDetails.new_role}</span>
                        : null}
                      {typeof eventDetails.departure_reason === "string"
                        ? <span className="text-xs text-muted-foreground">Motif : {eventDetails.departure_reason}</span>
                        : null}
                    </div>
                    <time dateTime={event.created_at} className="mt-2 block text-[11px] text-muted-foreground">
                      {eventDateLabel} · {eventTimeLabel}
                    </time>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );

  // Never load financial aggregates for members without explicit finance access.
  if (!canSeeFinancialDashboard) {
    return (
      <div className="space-y-6">
        <PageHeader title="Mon espace de travail" description={"Activité opérationnelle de " + context.activeOrganization.name + "."} badge={<Badge variant="info">Accès opérationnel</Badge>} />
        <div className="flex flex-col gap-6">
          <div style={{ order: widgetOrder("context", dashboardOrder) }} hidden={dashboardHidden.includes("context")}>
            <BusinessContextCard organization={context.activeOrganization} locations={context.locations} activeLocationId={context.activeLocation?.id ?? null} />
          </div>
          <div style={{ order: widgetOrder("operations", dashboardOrder) }} hidden={dashboardHidden.includes("operations")}>
            <Card>
              <CardHeader><CardTitle className="text-base">Suivi des opérations</CardTitle><CardDescription>Retrouvez uniquement les informations utiles à vos tâches et aux établissements qui vous sont attribués.</CardDescription></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="min-h-28 rounded-xl border border-border/70 bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md"><p className="font-medium">Ventes</p><p className="mt-1 text-sm text-muted-foreground">Consultez et suivez les opérations autorisées pour votre poste.</p></div>
                <div className="min-h-28 rounded-xl border border-border/70 bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md"><p className="font-medium">Stocks</p><p className="mt-1 text-sm text-muted-foreground">Surveillez les quantités et signalez les ruptures ou anomalies.</p></div>
                <div className="min-h-24 rounded-xl border border-border/70 bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md sm:col-span-2"><p className="font-medium">Consignes et signalements</p><p className="mt-1 text-sm text-muted-foreground">Faites remonter les incidents et demandez une validation pour les opérations sensibles.</p></div>
              </CardContent>
            </Card>
          </div>
          <div>{activityFeed}</div>
        <div style={{ order: widgetOrder("shortcuts", dashboardOrder) }} hidden={dashboardHidden.includes("shortcuts")}>
            <Card><CardHeader><CardTitle className="text-base">Mes raccourcis</CardTitle><CardDescription>Accès rapide aux modules autorisés pour votre rôle.</CardDescription></CardHeader>
              <CardContent className="flex flex-wrap gap-2">{shortcutModules.filter((module) => module.slug !== "dashboard").map((module) => <Link key={module.slug} href={moduleHref(module)} className="inline-flex min-h-11 items-center rounded-xl border border-border/70 bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{module.label}</Link>)}</CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  const timezone = context.activeOrganization.timezone;
  const { year, month, day } = datePartsInTimezone(timezone);
  const startDate = `${year}-${month}-01`;
  const endDate = `${year}-${month}-${day}`;
  const period = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone, month: "long", year: "numeric",
  }).format(new Date());

  const trendStartMs = Date.parse(`${startDate}T00:00:00.000Z`);
  const trendDays = Number(day);
  const trendBuckets = Math.min(6, trendDays);
  const trendRanges = Array.from({ length: trendBuckets }, (_, index) => {
    const firstOffset = Math.floor(index * trendDays / trendBuckets);
    const lastOffset = Math.floor((index + 1) * trendDays / trendBuckets) - 1;
    const bucketFrom = new Date(trendStartMs + firstOffset * 86_400_000).toISOString().slice(0, 10);
    const bucketTo = new Date(trendStartMs + lastOffset * 86_400_000).toISOString().slice(0, 10);
    return { bucketFrom, bucketTo };
  });

  // Load the monthly KPIs and chart buckets together to avoid serial network waits.
  const [{ data, error }, dashboardTrendResults] = await Promise.all([
    context.supabase.rpc("get_finance_report_summary", {
      p_organization_id: context.activeOrganization.id,
      p_location_id: context.activeLocation?.id ?? null,
      p_start_date: startDate,
      p_end_date: endDate,
    }),
    Promise.all(trendRanges.map(async ({ bucketFrom, bucketTo }) => {
      const result = await context.supabase.rpc("get_finance_report_summary", {
        p_organization_id: context.activeOrganization.id,
        p_location_id: context.activeLocation?.id ?? null,
        p_start_date: bucketFrom,
        p_end_date: bucketTo,
      });
      if (result.error || !result.data?.[0]) return null;
      const bucket = result.data[0] as FinanceSummary;
      return {
        label: bucketFrom === bucketTo
          ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(bucketFrom + "T00:00:00Z"))
          : bucketFrom.slice(8, 10) + "/" + bucketFrom.slice(5, 7) + "–" + bucketTo.slice(8, 10) + "/" + bucketTo.slice(5, 7),
        receipts: Number(bucket.sales_received_minor) + Number(bucket.invoice_received_minor) + Number(bucket.other_revenue_minor),
        expenses: Number(bucket.expenses_minor),
      };
    })),
  ]);
  const summary = !error && data?.[0] ? data[0] as FinanceSummary : null;
  const sales = summary ? Number(summary.sales_received_minor) : 0;
  const invoices = summary ? Number(summary.invoice_received_minor) : 0;
  const other = summary ? Number(summary.other_revenue_minor) : 0;
  const expenses = summary ? Number(summary.expenses_minor) : 0;
  const receipts = sales + invoices + other;
  const net = receipts - expenses;
  const operations = summary
    ? Number(summary.sales_payment_count) + Number(summary.invoice_payment_count) +
      Number(summary.other_revenue_count) + Number(summary.expense_count)
    : null;
  const currency = context.activeOrganization.base_currency;
  const dashboardTrend = dashboardTrendResults.filter((point): point is NonNullable<typeof point> => point !== null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description={`Vue d’ensemble de ${context.activeOrganization.name}.`}
        badge={<Badge variant="info">Espace de pilotage</Badge>}
        actions={
          <div className="hidden items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground sm:flex">
            <CalendarDays className="size-4" aria-hidden="true" /> {period}
          </div>
        }
      />

      <div className="flex flex-col gap-6">
        <div style={{ order: widgetOrder("context", dashboardOrder) }} hidden={dashboardHidden.includes("context")}>
          <BusinessContextCard organization={context.activeOrganization} locations={context.locations} activeLocationId={context.activeLocation?.id ?? null} />
        </div>
        <div style={{ order: widgetOrder("kpis", dashboardOrder) }} hidden={dashboardHidden.includes("kpis")}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Encaissements" value={summary ? money(receipts, currency) : "—"} hint={summary ? "Depuis le début du mois" : "Données non accessibles"} icon={TrendingUp} />
            <StatCard title="Dépenses" value={summary ? money(expenses, currency) : "—"} hint={summary ? "Depuis le début du mois" : "Données non accessibles"} icon={TrendingDown} />
            <StatCard title="Solde net" value={summary ? money(net, currency) : "—"} hint="Encaissements moins dépenses" icon={Landmark} />
            <StatCard title="Opérations" value={operations === null ? "—" : new Intl.NumberFormat("fr-FR").format(operations)} hint="Paiements et dépenses enregistrés" icon={Activity} />
          </div>
        </div>
        <div style={{ order: widgetOrder("analytics", dashboardOrder) }} hidden={dashboardHidden.includes("analytics")}>
          <FinanceAnalytics points={dashboardTrend} currency={currency} hasData={dashboardTrend.length > 0} distribution={[{ label: "Ventes", value: sales, color: "var(--chart-1)" }, { label: "Factures", value: invoices, color: "var(--chart-2)" }, { label: "Autres revenus", value: other, color: "var(--chart-3)" }, { label: "Dépenses", value: expenses, color: "var(--chart-5)" }]} />
        </div>
        <div style={{ order: widgetOrder("finance_details", dashboardOrder) }} hidden={dashboardHidden.includes("finance_details")}>
          <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
            <Card>
              <CardHeader><CardTitle className="text-base">Activité financière</CardTitle><CardDescription>Opérations réellement enregistrées en {period}.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {summary ? <>
                  {[["Paiements des ventes", sales], ["Paiements des factures", invoices], ["Autres revenus", other], ["Dépenses", -expenses]].map(([label, value]) => (
                    <div key={String(label)} className="flex items-center justify-between gap-4 text-sm"><span className="text-muted-foreground">{label}</span><span className="font-medium tabular-nums">{Number(value) < 0 ? "−" : ""}{money(Math.abs(Number(value)), currency)}</span></div>
                  ))}
                  <div className="flex items-center justify-between gap-4 border-t pt-4"><span className="text-sm font-semibold">Solde net de la période</span><span className="font-semibold tabular-nums">{money(net, currency)}</span></div>
                  <p className="text-xs text-muted-foreground">Les factures impayées ne sont pas comptées comme des encaissements. Les données sont limitées aux établissements autorisés.</p>
                </> : <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center"><CircleDollarSign className="mb-3 size-6 text-muted-foreground" aria-hidden="true" /><p className="text-sm font-medium">Données financières indisponibles</p><p className="mt-1 max-w-sm text-xs text-muted-foreground">Vérifiez que votre compte possède les permissions Finance et Ventes.</p></div>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Périmètre des données</CardTitle><CardDescription>Comment lire les indicateurs.</CardDescription></CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Du 1er au {day} {period}.</p>
                <p className="flex items-start gap-2"><CircleDollarSign className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Encaissements confirmés, autres revenus et dépenses sont séparés pour éviter les doubles comptages.</p>
                <p className="flex items-start gap-2"><ArrowUpRight className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Vue de l’établissement sélectionné ou de tous les établissements accessibles.</p>
              </CardContent>
            </Card>
          </div>
          <div className="mt-4 rounded-lg border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">{error ? "Les chiffres ne sont pas affichés : votre compte doit disposer des permissions Finance et Ventes." : "Les indicateurs sont calculés à partir de la base DailyFlow, sans estimation."}</div>
        </div>
        <div>{activityFeed}</div>
        <div style={{ order: widgetOrder("shortcuts", dashboardOrder) }} hidden={dashboardHidden.includes("shortcuts")}>
          <Card><CardHeader><CardTitle className="text-base">Mes raccourcis</CardTitle><CardDescription>Accès rapide aux modules autorisés pour votre rôle.</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-2">{shortcutModules.filter((module) => module.slug !== "dashboard").map((module) => <Link key={module.slug} href={moduleHref(module)} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent">{module.label}</Link>)}</CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
