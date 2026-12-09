import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, CircleDollarSign, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Finances" };

export default async function FinancesPage() {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("finance.read")) return <Card><CardContent className="p-6"><Badge variant="outline">Accès limité</Badge><p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les finances.</p></CardContent></Card>;
  if (!context.activeLocation) return <div className="space-y-6"><PageHeader title="Finances" description="Vue d'ensemble des mouvements financiers."/><Card><CardContent className="p-6 text-center"><p className="text-sm font-medium">Aucun établissement sélectionné</p><Link href="/locations" className="mt-3 inline-block text-sm text-primary hover:underline">Voir les établissements</Link></CardContent></Card></div>;

  const [expenseResult, revenueResult] = await Promise.all([
    context.supabase.from("expenses").select("amount_minor,currency,expense_date").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).order("expense_date",{ascending:false}).limit(100),
    context.supabase.from("other_revenues").select("amount_minor,currency,revenue_date").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).order("revenue_date",{ascending:false}).limit(100),
  ]);
  if (expenseResult.error || revenueResult.error) throw new Error("Impossible de charger le résumé financier.");
  const expenses = expenseResult.data ?? [];
  const revenues = revenueResult.data ?? [];
  const expenseTotal = expenses.reduce((sum,item)=>sum+Number(item.amount_minor),0);
  const revenueTotal = revenues.reduce((sum,item)=>sum+Number(item.amount_minor),0);
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const net = revenueTotal - expenseTotal;

  return <div className="space-y-6">
    <PageHeader title="Finances" description={"Vue financière de l'établissement : " + context.activeLocation.name} badge={<Badge variant="info">Données réelles</Badge>} actions={<><Link href="/expenses" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent"><ArrowDownRight className="size-4"/> Dépenses</Link><Link href="/revenues" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"><ArrowUpRight className="size-4"/> Revenus</Link></>}/>
    <div className="grid gap-4 md:grid-cols-3">
      <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Dépenses enregistrées</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(expenseTotal,currency)}</p><p className="mt-1 text-xs text-muted-foreground">{expenses.length} opérations récentes</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><TrendingDown className="size-5"/></span></CardContent></Card>
      <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Autres revenus</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(revenueTotal,currency)}</p><p className="mt-1 text-xs text-muted-foreground">{revenues.length} opérations récentes, hors ventes</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><TrendingUp className="size-5"/></span></CardContent></Card>
      <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Solde des autres mouvements</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(net,currency)}</p><p className="mt-1 text-xs text-muted-foreground">Autres revenus moins dépenses</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><CircleDollarSign className="size-5"/></span></CardContent></Card>
    </div>
    <Card><CardHeader><div className="flex items-center gap-2"><ChartNoAxesCombined className="size-4 text-muted-foreground"/><CardTitle className="text-base">Suivi financier</CardTitle></div><CardDescription>Résumé des 100 dernières dépenses et des 100 derniers revenus hors ventes de cet établissement.</CardDescription></CardHeader><CardContent><div className="grid gap-3 sm:grid-cols-2">
      <Link href="/expenses" className="rounded-lg border p-4 transition-colors hover:bg-muted/30"><div className="flex items-center justify-between"><p className="font-medium">Gérer les dépenses</p><ArrowUpRight className="size-4 text-muted-foreground"/></div><p className="mt-1 text-sm text-muted-foreground">Enregistrer les charges, leur catégorie, leur date et leur mode de paiement.</p></Link>
      <Link href="/revenues" className="rounded-lg border p-4 transition-colors hover:bg-muted/30"><div className="flex items-center justify-between"><p className="font-medium">Gérer les autres revenus</p><ArrowUpRight className="size-4 text-muted-foreground"/></div><p className="mt-1 text-sm text-muted-foreground">Suivre les entrées d&apos;argent qui ne proviennent pas des ventes.</p></Link>
    </div></CardContent></Card>
    <p className="text-xs text-muted-foreground">Ce résumé n&apos;est pas encore le bénéfice net ni la trésorerie complète. Le chiffre d&apos;affaires des ventes, les paiements, les créances, les dettes et les factures seront rapprochés dans les prochaines étapes.</p>
  </div>;
}
