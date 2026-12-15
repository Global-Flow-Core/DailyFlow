import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Receipt, TrendingDown } from "lucide-react";
import { createExpense } from "@/app/actions/finance";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Dépenses" };
type PageProps = { searchParams?: Promise<{ success?: string; error?: string; from?: string; to?: string; category?: string; payment?: string }> };
const errors: Record<string,string> = {
  "no-location":"Sélectionnez d'abord un établissement.",
  forbidden:"Votre rôle ne permet pas d'enregistrer des dépenses.",
  currency:"La devise de l'entreprise n'est pas prise en charge.",
  invalid:"Vérifiez les champs saisis et le montant.",
  save:"La dépense n'a pas pu être enregistrée. Réessayez.",
};
const paymentLabels: Record<string,string> = { cash:"Espèces", mobile_money:"Mobile Money", bank_transfer:"Virement", card:"Carte", other:"Autre" };

export default async function ExpensesPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("expenses");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canRead = permissions.has("finance.read");
  const canManage = permissions.has("finance.manage");
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  if (!canRead) return <Card><CardContent className="p-6"><Badge variant="outline">Accès limité</Badge><p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les dépenses.</p></CardContent></Card>;
  if (!context.activeLocation) return <div className="space-y-6"><PageHeader title="Dépenses" description="Suivez les charges de votre entreprise."/><Card><CardContent className="p-6 text-center"><p className="text-sm font-medium">Aucun établissement sélectionné</p><Link href="/locations" className="mt-3 inline-block text-sm text-primary hover:underline">Voir les établissements</Link></CardContent></Card></div>;

  const validDate = (value?: string) => { if (!value || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false; const date = new Date(value + "T00:00:00.000Z"); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; };
  const from = validDate(params.from) ? params.from! : "";
  const to = validDate(params.to) ? params.to! : "";
  const category = (params.category ?? "").trim().slice(0, 80);
  const payment = ["cash", "mobile_money", "bank_transfer", "card", "other"].includes(params.payment ?? "") ? params.payment! : "";
  let expenseQuery = context.supabase.from("expenses")
    .select("id, category, description, vendor, amount_minor, currency, expense_date, payment_method, reference, created_at")
    .eq("organization_id", context.activeOrganization.id).eq("location_id", context.activeLocation.id);
  if (from) expenseQuery = expenseQuery.gte("expense_date", from);
  if (to) expenseQuery = expenseQuery.lte("expense_date", to);
  if (category) expenseQuery = expenseQuery.ilike("category", `%${category}%`);
  if (payment) expenseQuery = expenseQuery.eq("payment_method", payment);
  const { data, error } = await expenseQuery.order("expense_date", { ascending:false }).order("created_at", { ascending:false }).limit(200);
  if (error) throw new Error("Impossible de charger les dépenses.");
  const expenses = data ?? [];
  const total = expenses.reduce((sum,item) => sum + Number(item.amount_minor), 0);

  return <div className="space-y-6">
    <PageHeader title="Dépenses" description={"Établissement : " + context.activeLocation.name} badge={<Badge variant="info">Données réelles</Badge>} actions={<Link href="/finances" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">Finances <ArrowUpRight className="size-4"/></Link>}/>
    {params.success === "created" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La dépense a été enregistrée.</p> : null}
    {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2">
      <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Dépenses affichées</p><p className="mt-1 text-2xl font-semibold tabular-nums">{expenses.length}</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><Receipt className="size-5"/></span></CardContent></Card>
      <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Total des dépenses affichées</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(total,currency)}</p><p className="mt-1 text-xs text-muted-foreground">100 dernières opérations maximum</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><TrendingDown className="size-5"/></span></CardContent></Card>
    </div>
    {canManage ? <Card><CardHeader><CardTitle className="text-base">Enregistrer une dépense</CardTitle><CardDescription>Montants dans la devise de référence de l&apos;entreprise : {currency}.</CardDescription></CardHeader><CardContent>
      <form action={createExpense} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-medium">Catégorie *<Input name="category" required maxLength={80} placeholder="Loyer, transport, électricité"/></label>
        <label className="grid gap-1.5 text-sm font-medium">Description *<Input name="description" required maxLength={500} placeholder="Objet de la dépense"/></label>
        <label className="grid gap-1.5 text-sm font-medium">Montant ({currency}) *<Input name="amount" type="number" min="1" step={currency === "XOF" || currency === "XAF" ? "1" : "0.01"} required placeholder="25000"/></label>
        <label className="grid gap-1.5 text-sm font-medium">Date *<Input name="expense_date" type="date" required/></label>
        <label className="grid gap-1.5 text-sm font-medium">Mode de paiement *<select name="payment_method" defaultValue="cash" required className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Virement</option><option value="card">Carte</option><option value="other">Autre</option></select></label>
        <label className="grid gap-1.5 text-sm font-medium">Fournisseur / bénéficiaire<Input name="vendor" maxLength={180} placeholder="Nom du fournisseur"/></label>
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Référence<Input name="reference" maxLength={160} placeholder="N° reçu ou transaction"/></label>
        <div className="sm:col-span-2 xl:col-span-3"><Button type="submit">Enregistrer la dépense</Button></div>
      </form>
    </CardContent></Card> : <Card><CardContent className="flex items-center gap-3 p-4"><Badge variant="outline">Lecture seule</Badge><p className="text-sm text-muted-foreground">Votre rôle peut consulter les dépenses, mais pas en créer.</p></CardContent></Card>}
    <Card><CardHeader><CardTitle className="text-base">Filtrer les dépenses</CardTitle><CardDescription>Affinez l’historique par période, catégorie ou moyen de paiement.</CardDescription></CardHeader><CardContent>
      <form method="get" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="grid gap-1.5 text-sm font-medium">Du<Input name="from" type="date" defaultValue={from}/></label>
        <label className="grid gap-1.5 text-sm font-medium">Au<Input name="to" type="date" defaultValue={to}/></label>
        <label className="grid gap-1.5 text-sm font-medium">Catégorie<Input name="category" maxLength={80} defaultValue={category} placeholder="Ex. transport"/></label>
        <label className="grid gap-1.5 text-sm font-medium">Paiement<select name="payment" defaultValue={payment} className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Tous</option><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Virement</option><option value="card">Carte</option><option value="other">Autre</option></select></label>
        <div className="flex items-end gap-2"><Button type="submit">Appliquer</Button><Link href="/expenses" className="inline-flex h-10 items-center rounded-md border px-3 text-sm">Effacer</Link></div>
      </form>
    </CardContent></Card>
    <Card><CardHeader><CardTitle className="text-base">Historique des dépenses</CardTitle><CardDescription>{expenses.length} opération(s) récente(s) pour cet établissement.</CardDescription></CardHeader><CardContent>
      {expenses.length === 0 ? <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center"><Receipt className="mb-2 size-6 text-muted-foreground"/><p className="text-sm font-medium">Aucune dépense enregistrée</p><p className="mt-1 text-xs text-muted-foreground">Les dépenses apparaîtront ici après leur enregistrement.</p></div> : <div className="df-table-scroll overflow-x-auto rounded-lg border" role="region" aria-label="Historique des dépenses, tableau défilant" tabIndex={0}><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Catégorie / description</th><th className="px-4 py-3 font-medium">Bénéficiaire</th><th className="px-4 py-3 font-medium">Paiement</th><th className="px-4 py-3 text-right font-medium">Montant</th></tr></thead><tbody className="divide-y">{expenses.map(item=><tr key={item.id} className="hover:bg-muted/20"><td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(item.expense_date+"T12:00:00"))}</td><td className="px-4 py-3"><p className="font-medium">{item.category}</p><p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p></td><td className="px-4 py-3 text-muted-foreground">{item.vendor || "—"}</td><td className="px-4 py-3"><Badge variant="outline">{paymentLabels[item.payment_method] ?? item.payment_method}</Badge></td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatMoney(Number(item.amount_minor),item.currency as CurrencyCode)}</td></tr>)}</tbody></table></div>}
    </CardContent></Card>
  </div>;
}
