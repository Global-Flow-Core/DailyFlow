import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, PiggyBank, TrendingDown } from "lucide-react";

import { createBudget, updateBudgetTarget } from "@/app/actions/finance";
import { PageHeader } from "@/components/page-header";
import { BudgetArchiveButton } from "@/components/finance/budget-archive-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { currencyExponent, formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Budgets" };
type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };

const errors: Record<string, string> = {
  "no-location": "Sélectionnez d'abord un établissement.",
  forbidden: "Votre rôle ne permet pas de gérer les budgets.",
  currency: "La devise de l'entreprise n'est pas prise en charge.",
  invalid: "Vérifiez la catégorie, le montant et les dates.",
  overlap: "Un budget actif existe déjà pour cette catégorie sur une période qui se chevauche.",
  save: "Le budget n'a pas pu être enregistré. Réessayez.",
  "not-active": "Ce budget est déjà archivé ou n'est plus disponible.",
  archive: "Le budget n'a pas pu être archivé. Réessayez.",
  update: "Le budget n'a pas pu être modifié. Réessayez.",
};

function percent(actual: number, planned: number) {
  return planned > 0 ? Math.round((actual / planned) * 100) : 0;
}

export default async function BudgetsPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("budgets");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canRead = permissions.has("finance.read");
  const canManage = permissions.has("finance.manage");
  const params = searchParams ? await searchParams : {};
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  if (!canRead) {
    return <Card><CardContent className="p-6"><Badge variant="outline">Accès limité</Badge><p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les budgets.</p></CardContent></Card>;
  }

  if (!context.activeLocation) {
    return <div className="space-y-6"><PageHeader title="Budgets" description="Définissez vos objectifs de dépenses."/><Card><CardContent className="p-6 text-center"><p className="text-sm font-medium">Aucun établissement sélectionné</p><Link href="/locations" className="mt-3 inline-block text-sm text-primary hover:underline">Voir les établissements</Link></CardContent></Card></div>;
  }

  const { data, error } = await context.supabase
    .from("budget_actuals")
    .select("budget_id,category,budget_amount_minor,actual_amount_minor,expense_count,currency,period_start,period_end,notes,status")
    .eq("organization_id", context.activeOrganization.id)
    .eq("location_id", context.activeLocation.id)
    .order("period_start", { ascending: false })
    .limit(200);

  if (error) throw new Error("Impossible de charger les budgets.");
  const budgets = data ?? [];
  const budgetIds = budgets.map((item) => item.budget_id);
  const { data: auditRows, error: auditError } = budgetIds.length
    ? await context.supabase.from("budget_audit_events")
        .select("id,budget_id,actor_id,previous_values,new_values,created_at")
        .eq("organization_id", context.activeOrganization.id)
        .eq("location_id", context.activeLocation.id)
        .in("budget_id", budgetIds)
        .order("created_at", { ascending: false })
        .limit(200)
    : { data: [], error: null };
  if (auditError) throw new Error("Impossible de charger l'historique des budgets.");
  const auditByBudget = new Map<string, NonNullable<typeof auditRows>>();
  for (const event of auditRows ?? []) auditByBudget.set(event.budget_id, [...(auditByBudget.get(event.budget_id) ?? []), event]);
  const plannedTotal = budgets.filter((item) => item.status === "active").reduce((sum, item) => sum + Number(item.budget_amount_minor), 0);
  const actualTotal = budgets.filter((item) => item.status === "active").reduce((sum, item) => sum + Number(item.actual_amount_minor), 0);
  const overBudgetCount = budgets.filter((item) => item.status === "active" && Number(item.actual_amount_minor) > Number(item.budget_amount_minor)).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets"
        description={"Objectifs et dépenses réelles — " + context.activeLocation.name}
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={<Link href="/finances" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">Finances <ArrowUpRight className="size-4"/></Link>}
      />
      {params.success === "created" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le budget a été créé.</p> : null}
      {params.success === "archived" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le budget a été archivé. Son historique et ses dépenses réelles sont conservés.</p> : null}
      {params.success === "updated" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le montant cible et la note ont été modifiés. La modification est enregistrée dans l&apos;audit.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Budgets actifs affichés</p><p className="mt-1 text-2xl font-semibold tabular-nums">{budgets.filter((item) => item.status === "active").length}</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><PiggyBank className="size-5"/></span></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Enveloppe budgétaire</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(plannedTotal, currency)}</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><PiggyBank className="size-5"/></span></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Dépenses réelles</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(actualTotal, currency)}</p><p className="mt-1 text-xs text-muted-foreground">{overBudgetCount} catégorie(s) au-dessus du budget</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><TrendingDown className="size-5"/></span></CardContent></Card>
      </div>

      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Créer un budget</CardTitle><CardDescription>Un budget est lié à une catégorie, un établissement et une période. Les dépenses réelles sont calculées automatiquement à partir des dépenses enregistrées.</CardDescription></CardHeader>
          <CardContent>
            <form action={createBudget} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <label className="grid gap-1.5 text-sm font-medium">Catégorie de dépense *<Input name="category" required maxLength={80} placeholder="Transport, loyer, salaires…"/></label>
              <label className="grid gap-1.5 text-sm font-medium">Montant prévu ({currency}) *<Input name="amount" type="number" min="1" step={currency === "XOF" || currency === "XAF" ? "1" : "0.01"} required placeholder="150000"/></label>
              <label className="grid gap-1.5 text-sm font-medium">Début de période *<Input name="period_start" type="date" required/></label>
              <label className="grid gap-1.5 text-sm font-medium">Fin de période *<Input name="period_end" type="date" required/></label>
              <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Note<Input name="notes" maxLength={500} placeholder="Objectif ou précision (facultatif)"/></label>
              <div className="sm:col-span-2 xl:col-span-3"><Button type="submit">Créer le budget</Button></div>
            </form>
          </CardContent>
        </Card>
      ) : <Card><CardContent className="flex items-center gap-3 p-4"><Badge variant="outline">Lecture seule</Badge><p className="text-sm text-muted-foreground">Votre rôle peut consulter les budgets, mais pas en créer.</p></CardContent></Card>}

      <Card>
        <CardHeader><CardTitle className="text-base">Suivi des budgets</CardTitle><CardDescription>{budgets.length} budget(s) affiché(s), maximum 200. Le réalisé provient des dépenses de même catégorie pendant la période définie.</CardDescription></CardHeader>
        <CardContent>
          {budgets.length === 0 ? (
            <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <PiggyBank className="mb-2 size-6 text-muted-foreground"/>
              <p className="text-sm font-medium">Aucun budget créé</p>
              <p className="mt-1 text-xs text-muted-foreground">Créez un premier budget pour suivre les dépenses par catégorie.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {budgets.map((item) => {
                const planned = Number(item.budget_amount_minor);
                const actual = Number(item.actual_amount_minor);
                const ratio = percent(actual, planned);
                const over = actual > planned;
                return (
                  <div key={item.budget_id} className="rounded-lg border p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{item.category}</p><Badge variant={item.status === "active" ? "outline" : "secondary"}>{item.status === "active" ? "Actif" : "Archivé"}</Badge>{over ? <Badge variant="destructive">Dépassé</Badge> : null}</div><p className="mt-1 text-xs text-muted-foreground">{new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(item.period_start+"T12:00:00"))} – {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(item.period_end+"T12:00:00"))}</p>{item.notes ? <p className="mt-1 text-xs text-muted-foreground">{item.notes}</p> : null}</div>
                      <div className="text-left sm:text-right"><p className="font-semibold tabular-nums">{formatMoney(actual, item.currency as CurrencyCode)} / {formatMoney(planned, item.currency as CurrencyCode)}</p><p className="text-xs text-muted-foreground">{item.expense_count} dépense(s) · {ratio}% utilisé</p></div>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"><div className={over ? "h-full rounded-full bg-destructive" : "h-full rounded-full bg-primary"} style={{ width: Math.min(ratio, 100) + "%" }}/></div>
                    {canManage && item.status === "active" ? (
                      <form action={updateBudgetTarget} className="mt-3 grid gap-2 rounded-lg bg-muted/30 p-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
                        <input type="hidden" name="budget_id" value={item.budget_id}/>
                        <label className="grid gap-1 text-xs font-medium">Nouveau plafond ({item.currency})
                          <Input name="amount" type="number" min="1" step={currencyExponent(item.currency as CurrencyCode) === 0 ? "1" : "0.01"} required defaultValue={(planned / 10 ** currencyExponent(item.currency as CurrencyCode)).toFixed(currencyExponent(item.currency as CurrencyCode))}/>
                        </label>
                        <label className="grid gap-1 text-xs font-medium">Note
                          <Input name="notes" maxLength={500} defaultValue={item.notes ?? ""} placeholder="Note facultative"/>
                        </label>
                        <Button type="submit" variant="outline" size="sm">Enregistrer</Button>
                      </form>
                    ) : null}
                    {canManage && item.status === "active" ? <div className="mt-2 flex justify-end"><BudgetArchiveButton budgetId={item.budget_id}/></div> : null}
                    {over ? <p className="mt-2 text-xs text-destructive">Dépassement : {formatMoney(actual-planned, item.currency as CurrencyCode)}.</p> : <p className="mt-2 text-xs text-muted-foreground">Reste disponible : {formatMoney(planned-actual, item.currency as CurrencyCode)}.</p>}
                    {(auditByBudget.get(item.budget_id) ?? []).length > 0 ? (
                      <div className="mt-3 border-t pt-3">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">Historique des modifications</p>
                        {(auditByBudget.get(item.budget_id) ?? []).map((event) => {
                          const previous = event.previous_values as { amount_minor?: number };
                          const next = event.new_values as { amount_minor?: number };
                          return <p key={event.id} className="text-xs text-muted-foreground">
                            {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.created_at))} · Plafond : {formatMoney(Number(previous.amount_minor ?? 0), item.currency as CurrencyCode)} → {formatMoney(Number(next.amount_minor ?? 0), item.currency as CurrencyCode)} · membre : {event.actor_id ? event.actor_id.slice(0, 8) : "compte supprimé"}
                          </p>;
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Les budgets sont des objectifs de dépenses, pas des soldes bancaires. Les montants réalisés ne prennent en compte que les dépenses effectivement enregistrées dans DailyFlow.</p>
    </div>
  );
}
