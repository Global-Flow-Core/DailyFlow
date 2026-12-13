import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, CircleDollarSign, TrendingDown, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Finances" };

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

function datePartsInTimezone(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: values.year, month: values.month, day: values.day };
}

export default async function FinancesPage() {
  await requireModuleReadPermission("finances");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );

  if (!permissions.has("finance.read") || !permissions.has("sales.read")) {
    return (
      <Card>
        <CardContent className="p-6">
          <Badge variant="outline">Accès limité</Badge>
          <p className="mt-3 text-sm text-muted-foreground">
            La consultation de ce rapport nécessite les permissions Finance et Ventes.
            Demandez à l’administrateur de votre entreprise de vérifier votre rôle.
          </p>
        </CardContent>
      </Card>
    );
  }

  const timezone = context.activeOrganization.timezone;
  const { year, month, day } = datePartsInTimezone(timezone);
  const startDate = `${year}-${month}-01`;
  const endDate = `${year}-${month}-${day}`;
  const period = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    month: "long",
    year: "numeric",
  }).format(new Date());

  const { data, error } = await context.supabase.rpc("get_finance_report_summary", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation?.id ?? null,
    p_start_date: startDate,
    p_end_date: endDate,
  });

  const summary = !error && data?.[0] ? (data[0] as FinanceSummary) : null;
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const sales = summary ? Number(summary.sales_received_minor) : 0;
  const invoices = summary ? Number(summary.invoice_received_minor) : 0;
  const other = summary ? Number(summary.other_revenue_minor) : 0;
  const expenses = summary ? Number(summary.expenses_minor) : 0;
  const receipts = sales + invoices + other;
  const net = receipts - expenses;
  const operations = summary
    ? Number(summary.sales_payment_count) +
      Number(summary.invoice_payment_count) +
      Number(summary.other_revenue_count) +
      Number(summary.expense_count)
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description={
          context.activeLocation
            ? `Vue financière de l’établissement : ${context.activeLocation.name}`
            : "Vue financière de tous vos établissements accessibles."
        }
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <>
            <Link
              href="/expenses"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent"
            >
              <ArrowDownRight className="size-4" /> Dépenses
            </Link>
            <Link
              href="/revenues"
              className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <ArrowUpRight className="size-4" /> Revenus
            </Link>
          </>
        }
      />

      <div className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
        Période : du 1er au {day} {period}. {operations} opération(s) prise(s) en compte.
      </div>

      {summary ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-muted-foreground">Encaissements</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(receipts, currency)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Ventes, factures et autres revenus</p>
                </div>
                <span className="rounded-lg bg-secondary p-3 text-primary"><TrendingUp className="size-5" /></span>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-muted-foreground">Dépenses</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(expenses, currency)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{Number(summary.expense_count)} opération(s)</p>
                </div>
                <span className="rounded-lg bg-secondary p-3 text-primary"><TrendingDown className="size-5" /></span>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-muted-foreground">Solde net de trésorerie</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(net, currency)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Encaissements moins dépenses</p>
                </div>
                <span className="rounded-lg bg-secondary p-3 text-primary"><CircleDollarSign className="size-5" /></span>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-muted-foreground">Opérations</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{new Intl.NumberFormat("fr-FR").format(operations)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Paiements et dépenses</p>
                </div>
                <span className="rounded-lg bg-secondary p-3 text-primary"><ChartNoAxesCombined className="size-5" /></span>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Détail des mouvements</CardTitle>
              <CardDescription>Tous les mouvements enregistrés sur la période, sans limite aux 100 dernières opérations.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { label: "Paiements des ventes", amount: sales, count: Number(summary.sales_payment_count), positive: true },
                { label: "Paiements des factures", amount: invoices, count: Number(summary.invoice_payment_count), positive: true },
                { label: "Autres revenus", amount: other, count: Number(summary.other_revenue_count), positive: true },
                { label: "Dépenses", amount: expenses, count: Number(summary.expense_count), positive: false },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.count} opération(s)</p>
                  </div>
                  <span className="font-semibold tabular-nums">
                    {item.positive ? "+" : "−"}{formatMoney(item.amount, currency)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 border-t pt-4">
                <span className="text-sm font-semibold">Solde net de la période</span>
                <span className="font-semibold tabular-nums">{formatMoney(net, currency)}</span>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="flex min-h-40 flex-col items-center justify-center p-6 text-center">
            <CircleDollarSign className="mb-3 size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Rapport financier indisponible</p>
            <p className="mt-1 max-w-lg text-xs text-muted-foreground">
              Le rapport n’a pas pu être chargé. Vérifiez vos permissions Finance et Ventes,
              puis réessayez. Aucun chiffre estimé n’est affiché.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ChartNoAxesCombined className="size-4 text-muted-foreground" />
            <CardTitle className="text-base">Gestion financière</CardTitle>
          </div>
          <CardDescription>Accédez aux registres détaillés de votre entreprise.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link href="/expenses" className="rounded-lg border p-4 transition-colors hover:bg-muted/30">
              <div className="flex items-center justify-between">
                <p className="font-medium">Gérer les dépenses</p>
                <ArrowUpRight className="size-4 text-muted-foreground" />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Enregistrer et consulter les charges de l’entreprise.</p>
            </Link>
            <Link href="/revenues" className="rounded-lg border p-4 transition-colors hover:bg-muted/30">
              <div className="flex items-center justify-between">
                <p className="font-medium">Gérer les autres revenus</p>
                <ArrowUpRight className="size-4 text-muted-foreground" />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Suivre les entrées d’argent qui ne proviennent pas des ventes.</p>
            </Link>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Ce solde est un indicateur de trésorerie sur les mouvements enregistrés, pas un bénéfice comptable.
        Les factures impayées ne sont pas considérées comme de l’argent encaissé.
      </p>
    </div>
  );
}
