"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from "@/lib/money";

type TrendPoint = { label: string; receipts: number; expenses: number };
type DistributionItem = { label: string; value: number; color: string };

type FinanceAnalyticsProps = {
  points: TrendPoint[];
  distribution: DistributionItem[];
  currency: string;
  hasData: boolean;
};

const money = (minorValue: number, currency: string) => {
  const safeCurrency = SUPPORTED_CURRENCIES.includes(currency as CurrencyCode)
    ? currency as CurrencyCode
    : "XOF";
  return formatMoney(minorValue, safeCurrency);
};

export function FinanceAnalytics({ points, distribution, currency, hasData }: FinanceAnalyticsProps) {
  const [metric, setMetric] = useState<"receipts" | "expenses">("receipts");
  const values = points.map((point) => point[metric]);
  const max = Math.max(1, ...values);
  const chartPoints = values.map((value, index) => ({
    x: points.length <= 1 ? 50 : 8 + (index / (points.length - 1)) * 84,
    y: 90 - (value / max) * 72,
    value,
    label: points[index].label,
  }));
  const line = chartPoints.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const area = chartPoints.length ? `${line} L ${chartPoints[chartPoints.length - 1].x} 94 L ${chartPoints[0].x} 94 Z` : "";
  const total = distribution.reduce((sum, item) => sum + item.value, 0);
  const segments = useMemo(() =>
    distribution.map((item, index) => {
      const start = distribution.slice(0, index).reduce(
        (sum, previous) => sum + (total > 0 ? (previous.value / total) * 100 : 0),
        0,
      );
      const end = start + (total > 0 ? (item.value / total) * 100 : 0);
      return `${item.color} ${start}% ${end}%`;
    }),
  [distribution, total]);

  return (
    <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
      <Card className="overflow-hidden border-border/70 shadow-sm">
        <CardHeader className="gap-3 border-b bg-gradient-to-r from-muted/25 via-card to-primary/[0.045] sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="text-base">Évolution financière</CardTitle>
            <CardDescription>Progression sur la période sélectionnée, calculée à partir des écritures réelles.</CardDescription>
          </div>
          <div className="inline-flex w-fit rounded-xl border border-border/70 bg-muted/50 p-1 shadow-inner" role="group" aria-label="Indicateur à afficher">
            <button type="button" onClick={() => setMetric("receipts")} aria-pressed={metric === "receipts"} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${metric === "receipts" ? "bg-background text-foreground shadow-sm ring-1 ring-border/60" : "text-muted-foreground hover:text-foreground"}`}>Entrées</button>
            <button type="button" onClick={() => setMetric("expenses")} aria-pressed={metric === "expenses"} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${metric === "expenses" ? "bg-background text-foreground shadow-sm ring-1 ring-border/60" : "text-muted-foreground hover:text-foreground"}`}>Dépenses</button>
          </div>
        </CardHeader>
        <CardContent>
          {hasData && points.length ? (
            <>
              <div className="mb-3 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums">{money(values.reduce((sum, value) => sum + value, 0), currency)}</span>
                <span className="text-xs text-muted-foreground">sur les intervalles affichés</span>
              </div>
              <div className="w-full">
                <svg viewBox="0 0 100 100" role="img" aria-label={`Courbe d'évolution des ${metric === "receipts" ? "encaissements" : "dépenses"}`} className="h-48 w-full overflow-visible sm:h-56">
                  {[18, 42, 66, 94].map((y) => <line key={y} x1="6" x2="94" y1={y} y2={y} stroke="currentColor" opacity=".12" strokeDasharray="1.5 2" />)}
                  <path d={area} fill={metric === "receipts" ? "var(--chart-1)" : "var(--chart-5)"} opacity=".13" />
                  <path d={line} fill="none" stroke={metric === "receipts" ? "var(--chart-1)" : "var(--chart-5)"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  {chartPoints.map((point) => (
                    <g key={point.label}>
                      <circle cx={point.x} cy={point.y} r="2.3" fill={metric === "receipts" ? "var(--chart-1)" : "var(--chart-5)"} stroke="var(--card)" strokeWidth="1" vectorEffect="non-scaling-stroke">
                        <title>{point.label} : {money(point.value, currency)}</title>
                      </circle>
                      <text x={point.x} y="99" textAnchor="middle" fill="currentColor" opacity=".65" fontSize="3.1">{point.label}</text>
                    </g>
                  ))}
                </svg>
              </div>
              <div className="mt-3 rounded-xl border bg-muted/20 p-3" aria-label="Valeurs exactes du graphique">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Détail par période · {metric === "receipts" ? "Entrées" : "Dépenses"}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {chartPoints.map((point) => (
                    <div key={point.label} className="min-w-0 rounded-lg bg-background/80 px-2.5 py-2">
                      <p className="text-[11px] text-muted-foreground">{point.label}</p>
                      <p className="truncate text-xs font-semibold tabular-nums">{money(point.value, currency)}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-4 space-y-3 border-t pt-4">
                {[
                  { label: "Encaissements", value: points.reduce((sum, point) => sum + point.receipts, 0), color: "var(--chart-1)" },
                  { label: "Dépenses", value: points.reduce((sum, point) => sum + point.expenses, 0), color: "var(--chart-5)" },
                ].map((item) => {
                  const maximum = Math.max(1, ...points.map((point) => Math.max(point.receipts, point.expenses)));
                  return (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex justify-between gap-3 text-xs">
                        <span className="text-muted-foreground">{item.label}</span>
                        <span className="font-medium tabular-nums">{money(item.value, currency)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, item.value / (maximum * points.length) * 100)}%`, backgroundColor: item.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex min-h-56 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Aucune donnée réelle sur cette période.</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Répartition des mouvements</CardTitle>
          <CardDescription>Part de chaque catégorie dans les flux enregistrés.</CardDescription>
        </CardHeader>
        <CardContent>
          {total > 0 ? (
            <>
              <div className="mx-auto flex size-44 items-center justify-center rounded-full" style={{ background: `conic-gradient(${segments.join(", ")})` }}>
                <div className="flex size-28 flex-col items-center justify-center rounded-full bg-card text-center">
                  <span className="text-xs text-muted-foreground">Total des flux</span>
                  <span className="max-w-24 text-sm font-semibold tabular-nums">{money(total, currency)}</span>
                </div>
              </div>
              <div className="mt-5 space-y-3">
                {distribution.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2"><span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} /><span className="truncate text-muted-foreground">{item.label}</span></span>
                    <span className="shrink-0 font-medium tabular-nums">{total ? Math.round(item.value / total * 100) : 0}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex min-h-56 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">La répartition apparaîtra dès les premières opérations.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
