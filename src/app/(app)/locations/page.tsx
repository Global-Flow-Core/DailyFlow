import { requireModuleReadPermission } from "@/lib/permissions";
import type { Metadata } from "next";
import { ArrowLeftRight, Check, MapPin, Plus, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { selectActiveLocation } from "@/app/actions/location";
import { LocationCreateForm } from "@/components/organizations/location-create-form";
import { LocationEditForm } from "@/components/organizations/location-edit-form";
import { FinanceAnalytics } from "@/components/reports/finance-analytics";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserOrganizationRole } from "@/lib/organizations";
import { formatMoney, type CurrencyCode } from "@/lib/money";

export const metadata: Metadata = { title: "Établissements" };

type LocationsPageProps = {
  searchParams: Promise<{ created?: string; updated?: string; error?: string; from?: string; to?: string }>;
};

type ReportSummary = {
  sales_received_minor: string | number;
  invoice_received_minor: string | number;
  other_revenue_minor: string | number;
  expenses_minor: string | number;
  sales_payment_count: string | number;
  invoice_payment_count: string | number;
  other_revenue_count: string | number;
  expense_count: string | number;
};

const errorMessages: Record<string, string> = {
  invalid: "Vérifiez le nom et le code de l'établissement.",
  "duplicate-code": "Ce code est déjà utilisé dans cette entreprise.",
  forbidden: "Vous n'avez pas les droits pour gérer cet établissement.",
  save: "L'établissement n'a pas pu être enregistré. Réessayez.",
  "no-accessible-location": "Aucun établissement accessible n'a été trouvé pour cette entreprise.",
};

function dateInTimezone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || "Africa/Abidjan",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function validDate(value?: string): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function emptySummary(): ReportSummary {
  return {
    sales_received_minor: 0, invoice_received_minor: 0, other_revenue_minor: 0,
    expenses_minor: 0, sales_payment_count: 0, invoice_payment_count: 0,
    other_revenue_count: 0, expense_count: 0,
  };
}

function asBigInt(value: string | number | undefined): bigint {
  try { return BigInt(value ?? 0); } catch { return BigInt(0); }
}

export default async function LocationsPage({ searchParams }: LocationsPageProps) {
  await requireModuleReadPermission("locations");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams,
  ]);
  const [role, locationDetailsResult] = await Promise.all([
    getUserOrganizationRole(
      context.supabase,
      context.activeOrganization.id,
      context.user.id,
    ),
    context.supabase
      .from("locations")
      .select("id, address_line, city")
      .eq("organization_id", context.activeOrganization.id),
  ]);
  const canManage = role === "owner";
  const { data: locationDetails, error: locationDetailsError } = locationDetailsResult;

  if (locationDetailsError) {
    throw new Error("Impossible de charger les informations des établissements.");
  }
  const detailsById = new Map((locationDetails ?? []).map((location) => [location.id, location]));

  // Le bilan consolidé est réservé au propriétaire. Chaque établissement est interrogé
  // séparément afin de conserver son nom et de ne jamais mélanger les sites.
  const today = dateInTimezone(context.activeOrganization.timezone);
  const defaultFrom = `${today.slice(0, 7)}-01`;
  const requestedFrom = validDate(params.from) ? params.from : defaultFrom;
  const requestedTo = validDate(params.to) ? params.to : today;
  const requestedRangeDays = (Date.parse(requestedTo + "T00:00:00.000Z") - Date.parse(requestedFrom + "T00:00:00.000Z")) / 86_400_000;
  const invalidRequestedPeriod =
    requestedTo < requestedFrom ||
    requestedTo > today ||
    requestedFrom > today ||
    requestedRangeDays > 3660;
  const from = invalidRequestedPeriod ? defaultFrom : requestedFrom;
  const to = invalidRequestedPeriod ? today : requestedTo;
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  const locationReports = canManage
    ? await Promise.all(context.locations.map(async (location) => {
        const { data, error } = await context.supabase.rpc("get_finance_report_summary", {
          p_organization_id: context.activeOrganization.id,
          p_location_id: location.id,
          p_start_date: from,
          p_end_date: to,
        });
        if (error) throw new Error("Impossible de charger le bilan financier des établissements.");
        const summary = ((data ?? [])[0] ?? emptySummary()) as ReportSummary;
        const sales = asBigInt(summary.sales_received_minor);
        const invoices = asBigInt(summary.invoice_received_minor);
        const other = asBigInt(summary.other_revenue_minor);
        const expenses = asBigInt(summary.expenses_minor);
        return {
          id: location.id,
          name: location.name,
          receipts: sales + invoices + other,
          sales,
          invoices,
          other,
          expenses,
          net: sales + invoices + other - expenses,
          paymentsCount: asBigInt(summary.sales_payment_count) + asBigInt(summary.invoice_payment_count) + asBigInt(summary.other_revenue_count),
          expensesCount: asBigInt(summary.expense_count),
        };
      }))
    : [];

  const totals = locationReports.reduce((result, item) => ({
    receipts: result.receipts + item.receipts,
    sales: result.sales + item.sales,
    invoices: result.invoices + item.invoices,
    other: result.other + item.other,
    expenses: result.expenses + item.expenses,
    net: result.net + item.net,
    paymentsCount: result.paymentsCount + item.paymentsCount,
    expensesCount: result.expensesCount + item.expensesCount,
  }), {
    receipts: BigInt(0), sales: BigInt(0), invoices: BigInt(0), other: BigInt(0), expenses: BigInt(0),
    net: BigInt(0), paymentsCount: BigInt(0), expensesCount: BigInt(0),
  });

  const chartPoints = locationReports.map((item) => ({
    label: item.name.length > 14 ? item.name.slice(0, 12) + "…" : item.name,
    receipts: Number(item.receipts),
    expenses: Number(item.expenses),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Établissements"
        description={"Gérez les sites rattachés à " + context.activeOrganization.name + "."}
        badge={<Badge variant="outline">{context.locations.length} établissement(s) accessible(s)</Badge>}
      />

      {params.created === "1" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          Le nouvel établissement a été ajouté.
        </p>
      ) : null}
      {params.updated === "1" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          Les informations de l&apos;établissement ont été mises à jour.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {errorMessages[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      {canManage ? (
        <section className="space-y-4" aria-labelledby="consolidated-finances-title">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Badge variant="info">Vue confidentielle · Employeur</Badge>
              <h2 id="consolidated-finances-title" className="mt-2 text-xl font-semibold">Analyse générale de l&apos;entreprise</h2>
              <p className="text-sm text-muted-foreground">Bilan consolidé de tous les établissements, avec comparaison site par site.</p>
            </div>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Période d&apos;analyse</CardTitle>
              <CardDescription>Les montants sont calculés à partir des encaissements et dépenses réellement enregistrés.</CardDescription>
            </CardHeader>
            <CardContent>
              <form action="/locations" method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-2">
                  <label htmlFor="locations-from" className="text-sm font-medium">Du</label>
                  <Input id="locations-from" name="from" type="date" max={today} defaultValue={from} required />
                </div>
                <div className="flex-1 space-y-2">
                  <label htmlFor="locations-to" className="text-sm font-medium">Au</label>
                  <Input id="locations-to" name="to" type="date" max={today} defaultValue={to} required />
                </div>
                <button type="submit" className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">Actualiser l&apos;analyse</button>
              </form>
              {(params.from && !validDate(params.from)) || (params.to && !validDate(params.to)) || invalidRequestedPeriod ? (
                <p className="mt-3 text-sm text-destructive">La période est invalide, future ou dépasse 10 ans. La période par défaut est affichée.</p>
              ) : null}
            </CardContent>
          </Card>

          {locationReports.length ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card><CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground"><TrendingUp className="size-4" /> Revenus encaissés</div>
                  <p className="mt-2 text-xl font-semibold tabular-nums">{formatMoney(totals.receipts, currency)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{totals.paymentsCount.toString()} encaissement(s)</p>
                </CardContent></Card>
                <Card><CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground"><TrendingDown className="size-4" /> Dépenses / sorties</div>
                  <p className="mt-2 text-xl font-semibold tabular-nums">{formatMoney(totals.expenses, currency)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{totals.expensesCount.toString()} dépense(s)</p>
                </CardContent></Card>
                <Card><CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground"><Wallet className="size-4" /> {totals.net < BigInt(0) ? "Perte nette estimée" : "Excédent net des flux"}</div>
                  <p className="mt-2 text-xl font-semibold tabular-nums">{formatMoney(totals.net < BigInt(0) ? -totals.net : totals.net, currency)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Écart entre encaissements et dépenses enregistrées</p>
                </CardContent></Card>
                <Card><CardContent className="p-4">
                  <p className="text-sm text-muted-foreground">Établissements analysés</p>
                  <p className="mt-2 text-xl font-semibold tabular-nums">{locationReports.length}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Sur la période sélectionnée</p>
                </CardContent></Card>
              </div>

              <FinanceAnalytics
                points={chartPoints}
                currency={currency}
                hasData={chartPoints.some((point) => point.receipts > 0 || point.expenses > 0)}
                distribution={[
                  { label: "Encaissements des ventes", value: Number(totals.sales), color: "var(--chart-1)" },
                  { label: "Encaissements des factures", value: Number(totals.invoices), color: "var(--chart-2)" },
                  { label: "Autres revenus", value: Number(totals.other), color: "var(--chart-3)" },
                  { label: "Dépenses", value: Number(totals.expenses), color: "var(--chart-5)" },
                ]}
              />

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Comparaison détaillée par établissement</CardTitle>
                  <CardDescription>Chaque ligne correspond à un établissement précis. Les montants utilisent la devise de référence de l&apos;entreprise.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {locationReports.map((item) => (
                    <div key={item.id} className="rounded-xl border p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-semibold">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.paymentsCount.toString()} encaissement(s) · {item.expensesCount.toString()} dépense(s)</p>
                        </div>
                        <Badge variant={item.net >= BigInt(0) ? "success" : "destructive"}>{item.net >= BigInt(0) ? "Flux net positif" : "Flux net négatif"}</Badge>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <div><p className="text-xs text-muted-foreground">Ventes encaissées</p><p className="mt-1 text-sm font-semibold tabular-nums">{formatMoney(item.sales, currency)}</p></div>
                        <div><p className="text-xs text-muted-foreground">Factures encaissées</p><p className="mt-1 text-sm font-semibold tabular-nums">{formatMoney(item.invoices, currency)}</p></div>
                        <div><p className="text-xs text-muted-foreground">Autres revenus</p><p className="mt-1 text-sm font-semibold tabular-nums">{formatMoney(item.other, currency)}</p></div>
                        <div><p className="text-xs text-muted-foreground">Dépenses</p><p className="mt-1 text-sm font-semibold tabular-nums">{formatMoney(item.expenses, currency)}</p></div>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t pt-3 text-sm">
                        <span className="text-muted-foreground">{item.net < BigInt(0) ? "Perte nette estimée" : "Excédent net des flux"}</span>
                        <span className="font-semibold tabular-nums">{formatMoney(item.net < BigInt(0) ? -item.net : item.net, currency)}</span>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <p className="text-xs text-muted-foreground">Important : le solde net présenté correspond aux encaissements moins les dépenses enregistrées. Il ne constitue pas un bénéfice comptable certifié et n&apos;inclut pas automatiquement les charges ou coûts qui n&apos;ont pas été saisis dans DailyFlow.</p>
            </>
          ) : (
            <Card><CardContent className="p-6 text-sm text-muted-foreground">Ajoutez ou activez des établissements pour afficher l&apos;analyse consolidée.</CardContent></Card>
          )}
        </section>
      ) : (
        <Card><CardContent className="p-4 text-sm text-muted-foreground">L&apos;analyse financière consolidée de l&apos;entreprise est réservée à son employeur.</CardContent></Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="size-5 text-primary" />
            <CardTitle className="text-base">Basculer entre vos établissements</CardTitle>
          </div>
          <CardDescription>
            Sélectionnez le site sur lequel vous souhaitez travailler. Le tableau de bord, les ventes, les stocks et les rapports utiliseront l’établissement actif. Seuls les établissements auxquels votre compte a accès sont proposés.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {context.locations.map((location) => {
            const details = detailsById.get(location.id);
            return (
              <div key={location.id} className="space-y-3 rounded-lg border p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                      <MapPin className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{location.name}</p>
                      <p className="text-xs text-muted-foreground">Code : {location.code}</p>
                      {details?.city ? <p className="text-xs text-muted-foreground">{details.city}</p> : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {location.is_primary ? <Badge variant="info">Principal</Badge> : null}
                    {context.activeLocation?.id === location.id ? (
                      <Badge variant="success"><Check className="mr-1 size-3" />Actuellement actif</Badge>
                    ) : (
                      <form action={selectActiveLocation}>
                        <input type="hidden" name="locationId" value={location.id} />
                        <button type="submit" className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          Basculer vers ce site
                        </button>
                      </form>
                    )}
                  </div>
                </div>
                {canManage ? <LocationEditForm location={{ ...location, ...details }} /> : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Plus className="size-5 text-primary" />
              <CardTitle className="text-base">Ajouter un établissement</CardTitle>
            </div>
            <CardDescription>Ajoutez une agence, un magasin, un dépôt ou un autre site de votre entreprise.</CardDescription>
          </CardHeader>
          <CardContent><LocationCreateForm /></CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">Seul le propriétaire peut créer ou modifier les établissements. Les autres membres peuvent uniquement basculer vers les sites qui leur sont attribués.</p>
      )}
    </div>
  );
}
