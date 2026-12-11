import type { Metadata } from "next";
import { Activity, ArrowUpRight, BarChart3, CalendarDays, CircleDollarSign, Landmark, TrendingDown, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { BusinessContextCard } from "@/components/dashboard/business-context-card";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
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

function money(minor: number, currency: string) {
  const digits = currency === "XOF" || currency === "XAF" ? 0 : 2;
  return new Intl.NumberFormat("fr-FR", {
    style: "currency", currency, maximumFractionDigits: digits,
  }).format(Number(minor) / 10 ** digits);
}

export default async function DashboardPage() {
  const context = await getActiveBusinessContext();
  const timezone = context.activeOrganization.timezone;
  const { year, month, day } = datePartsInTimezone(timezone);
  const startDate = `${year}-${month}-01`;
  const endDate = `${year}-${month}-${day}`;
  const period = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone, month: "long", year: "numeric",
  }).format(new Date());

  const { data, error } = await context.supabase.rpc("get_finance_report_summary", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation?.id ?? null,
    p_start_date: startDate,
    p_end_date: endDate,
  });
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

      <BusinessContextCard
        organization={context.activeOrganization}
        locations={context.locations}
        activeLocationId={context.activeLocation?.id ?? null}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Encaissements" value={summary ? money(receipts, currency) : "—"} hint={summary ? "Depuis le début du mois" : "Données non accessibles"} icon={TrendingUp} />
        <StatCard title="Dépenses" value={summary ? money(expenses, currency) : "—"} hint={summary ? "Depuis le début du mois" : "Données non accessibles"} icon={TrendingDown} />
        <StatCard title="Solde net" value={summary ? money(net, currency) : "—"} hint="Encaissements moins dépenses" icon={Landmark} />
        <StatCard title="Opérations" value={operations === null ? "—" : new Intl.NumberFormat("fr-FR").format(operations)} hint="Paiements et dépenses enregistrés" icon={Activity} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Activité financière</CardTitle>
            <CardDescription>Opérations réellement enregistrées en {period}.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {summary ? (
              <>
                {[
                  ["Paiements des ventes", sales],
                  ["Paiements des factures", invoices],
                  ["Autres revenus", other],
                  ["Dépenses", -expenses],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex items-center justify-between gap-4 text-sm">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-medium tabular-nums">{Number(value) < 0 ? "−" : ""}{money(Math.abs(Number(value)), currency)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-4 border-t pt-4">
                  <span className="text-sm font-semibold">Solde net de la période</span>
                  <span className="font-semibold tabular-nums">{money(net, currency)}</span>
                </div>
                <p className="text-xs text-muted-foreground">Les factures impayées ne sont pas comptées comme des encaissements. Les données sont limitées aux établissements autorisés.</p>
              </>
            ) : (
              <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
                <CircleDollarSign className="mb-3 size-6 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm font-medium">Données financières indisponibles</p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">Vérifiez que votre compte possède les permissions Finance et Ventes.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Périmètre des données</CardTitle>
            <CardDescription>Comment lire les indicateurs.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Du 1er au {day} {period}.</p>
            <p className="flex items-start gap-2"><CircleDollarSign className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Encaissements confirmés, autres revenus et dépenses sont séparés pour éviter les doubles comptages.</p>
            <p className="flex items-start gap-2"><ArrowUpRight className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Vue de l’établissement sélectionné ou de tous les établissements accessibles.</p>
          </CardContent>
        </Card>
      </div>

      <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
        {error
          ? "Les chiffres ne sont pas affichés : votre compte doit disposer des permissions Finance et Ventes."
          : "Les indicateurs sont calculés à partir de la base DailyFlow, sans estimation."}
      </div>
    </div>
  );
}
