import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, FileText } from "lucide-react";

import { convertQuoteToInvoice, createQuote, updateQuoteStatus } from "@/app/actions/finance";
import { DocumentItemsEditor } from "@/components/finance/document-items-editor";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Devis" };
type PageProps = { searchParams?: Promise<{ success?: string; error?: string; status?: string; from?: string; to?: string; q?: string }> };
const errors: Record<string,string> = {
  "no-location":"Sélectionnez d'abord un établissement.",
  forbidden:"Votre rôle ne permet pas de gérer les devis.",
  currency:"La devise de l'entreprise n'est pas prise en charge.",
  invalid:"Vérifiez les informations, les dates et le montant.",
  save:"Le devis n'a pas pu être créé. Réessayez.",
  "invalid-status":"Ce changement de statut n'est pas autorisé.",
  expired:"Ce devis a expiré. Il ne peut plus être accepté ni converti en facture.",
  convert:"Le devis n'a pas pu être converti. Vérifiez son statut et sa date de validité.",
};
const statusLabels: Record<string,string> = { sent:"Envoyé", accepted:"Accepté", rejected:"Refusé", cancelled:"Annulé", converted:"Converti" };

export default async function QuotesPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("quotes");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(context.supabase,context.activeOrganization.id,context.user.id);
  const canRead = permissions.has("finance.read");
  const canManage = permissions.has("finance.manage");
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  if (!canRead) return <Card><CardContent className="p-6"><Badge variant="outline">Accès limité</Badge><p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les devis.</p></CardContent></Card>;
  if (!context.activeLocation) return <div className="space-y-6"><PageHeader title="Devis" description="Préparez et suivez les propositions commerciales."/><Card><CardContent className="p-6 text-center"><p className="text-sm font-medium">Aucun établissement sélectionné</p><Link href="/locations" className="mt-3 inline-block text-sm text-primary hover:underline">Voir les établissements</Link></CardContent></Card></div>;

  const validFilterDate = (value?: string) => { if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(value + "T00:00:00.000Z"); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; };
  const filterFrom = validFilterDate(params.from) ? params.from! : "";
  const filterTo = validFilterDate(params.to) ? params.to! : "";
  const filterStatus = ["sent","accepted","rejected","cancelled","converted"].includes(params.status ?? "") ? params.status! : "";
  const filterQuery = (params.q ?? "").trim().slice(0, 80);
  let quoteQuery = context.supabase.from("quotes").select("id,customer_id,quote_number,status,issue_date,valid_until,currency,subtotal_minor,discount_minor,tax_minor,total_minor,notes,converted_invoice_id,created_at")
    .eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id);
  if (filterFrom) quoteQuery = quoteQuery.gte("issue_date",filterFrom);
  if (filterTo) quoteQuery = quoteQuery.lte("issue_date",filterTo);
  if (filterStatus) quoteQuery = quoteQuery.eq("status",filterStatus);
  if (filterQuery) quoteQuery = quoteQuery.ilike("quote_number", `%${filterQuery}%`);
  const [{data: quotesData,error}, {data: customersData}] = await Promise.all([
    quoteQuery.order("issue_date",{ascending:false}).order("created_at",{ascending:false}).limit(200),
    context.supabase.from("customers").select("id,name,company_name").eq("organization_id",context.activeOrganization.id).eq("is_active",true).order("name").limit(500),
  ]);
  if (error) throw new Error("Impossible de charger les devis.");
  const quotes=quotesData??[];
  const customers=customersData??[];
  const quoteIds=quotes.map(item=>item.id);
  const {data:itemRows,error:itemError}=quoteIds.length ? await context.supabase.from("quote_items").select("id,quote_id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).in("quote_id",quoteIds) : {data:[],error:null};
  if (itemError) throw new Error("Impossible de charger les lignes des devis.");
  const customerNames=new Map(customers.map(customer=>[customer.id,customer.company_name||customer.name]));
  const itemsByQuote=new Map<string,typeof itemRows>();
  for(const item of itemRows??[]) itemsByQuote.set(item.quote_id,[...(itemsByQuote.get(item.quote_id)??[]),item]);
  const totalQuotes=quotes.reduce((sum,item)=>sum+Number(item.total_minor),0);
  const quoteTodayParts = (() => {
    const timeZone = context.activeOrganization.timezone || "Africa/Abidjan";
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date());
    } catch {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Abidjan",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date());
    }
  })();
  const quoteTodayValues = Object.fromEntries(
    quoteTodayParts.map((part) => [part.type, part.value]),
  );
  const today = `${quoteTodayValues.year}-${quoteTodayValues.month}-${quoteTodayValues.day}`;

  return <div className="space-y-6">
    <PageHeader title="Devis" description={"Propositions commerciales — "+context.activeLocation.name} badge={<Badge variant="info">Données réelles</Badge>} actions={<Link href="/invoices" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">Factures <ArrowUpRight className="size-4"/></Link>}/>
    {params.success==="created" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le devis a été créé et numéroté.</p> : null}
    {params.success==="status" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le statut du devis a été mis à jour.</p> : null}
    {params.success==="converted" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le devis accepté a été converti en facture.</p> : null}
    {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error]??"Une erreur est survenue."}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2"><Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Devis affichés</p><p className="mt-1 text-2xl font-semibold tabular-nums">{quotes.length}</p></CardContent></Card><Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Valeur totale des devis affichés</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(totalQuotes,currency)}</p></CardContent></Card></div>

    {canManage ? <Card><CardHeader><CardTitle className="text-base">Créer un devis</CardTitle><CardDescription>Le devis est envoyé dès sa création. Son numéro est attribué automatiquement.</CardDescription></CardHeader><CardContent>
      <form action={createQuote} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-medium">Client (facultatif)<select name="customer_id" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Client non renseigné</option>{customers.map(customer=><option key={customer.id} value={customer.id}>{customer.company_name||customer.name}</option>)}</select></label>
        <DocumentItemsEditor currency={currency} documentLabel="devis" />
        <label className="grid gap-1.5 text-sm font-medium">Date d&apos;émission *<Input name="issue_date" type="date" required/></label>
        <label className="grid gap-1.5 text-sm font-medium">Valide jusqu&apos;au *<Input name="valid_until" type="date" required/></label>
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2 xl:col-span-3">Notes<Input name="notes" maxLength={1000} placeholder="Conditions ou précisions facultatives"/></label>
        <div className="sm:col-span-2 xl:col-span-3"><Button type="submit">Créer et envoyer le devis</Button></div>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">Les montants définitifs, remises et taxes sont recalculés et validés par le serveur avant émission.</p>
    </CardContent></Card>:null}

    <Card><CardHeader><CardTitle className="text-base">Filtrer les devis</CardTitle><CardDescription>Recherchez par numéro, statut et période d’émission.</CardDescription></CardHeader><CardContent>
      <form method="get" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="grid gap-1.5 text-sm font-medium">Numéro<Input name="q" maxLength={80} defaultValue={filterQuery} placeholder="N° de document"/></label>
        <label className="grid gap-1.5 text-sm font-medium">Statut<select name="status" defaultValue={filterStatus} className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Tous</option><option value="sent">Envoyé</option><option value="accepted">Accepté</option><option value="rejected">Refusé</option><option value="cancelled">Annulé</option><option value="converted">Converti</option></select></label>
        <label className="grid gap-1.5 text-sm font-medium">Du<Input name="from" type="date" defaultValue={filterFrom}/></label>
        <label className="grid gap-1.5 text-sm font-medium">Au<Input name="to" type="date" defaultValue={filterTo}/></label>
        <div className="flex items-end gap-2"><Button type="submit">Appliquer</Button><Link href="/quotes" className="inline-flex h-10 items-center rounded-md border px-3 text-sm">Effacer</Link></div>
      </form>
    </CardContent></Card>
    <Card><CardHeader><CardTitle className="text-base">Historique des devis</CardTitle><CardDescription>{quotes.length} devis affiché(s), maximum 200 pour cet établissement.</CardDescription></CardHeader><CardContent>
      {quotes.length===0 ? <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center"><FileText className="mb-2 size-6 text-muted-foreground"/><p className="text-sm font-medium">Aucun devis</p><p className="mt-1 text-xs text-muted-foreground">Les devis créés apparaîtront ici.</p></div>:<div className="space-y-4">
        {quotes.map(quote=>{
          const expired=(quote.status==="sent"||quote.status==="accepted")&&quote.valid_until<today;
          const status=expired?"Expiré":statusLabels[quote.status]??quote.status;
          const items=itemsByQuote.get(quote.id)??[];
          return <div key={quote.id} className="rounded-xl border bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div><div className="flex flex-wrap items-center gap-2"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{quote.quote_number}</p><Link href={`/quotes/${quote.id}/print`} className="text-xs font-medium text-primary hover:underline">PDF</Link></div><Badge variant={expired||quote.status==="rejected"||quote.status==="cancelled"?"destructive":quote.status==="accepted"?"default":"outline"}>{status}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{quote.customer_id?customerNames.get(quote.customer_id)??"Client":"Client non renseigné"}</p><p className="mt-1 text-xs text-muted-foreground">Émis le {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(quote.issue_date+"T12:00:00"))} · Valide jusqu&apos;au {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(quote.valid_until+"T12:00:00"))}</p></div>
              <p className="text-lg font-semibold tabular-nums">{formatMoney(Number(quote.total_minor),quote.currency as CurrencyCode)}</p>
            </div>
            {items.length?<div className="mt-3 space-y-1 border-t pt-3">{items.map(item=><div key={item.id} className="flex justify-between gap-3 text-sm"><span className="min-w-0"><span className="block">{item.description} × {item.quantity}</span><span className="block text-xs text-muted-foreground">PU {formatMoney(Number(item.unit_price_minor),quote.currency as CurrencyCode)} · Remise {formatMoney(Number(item.discount_minor),quote.currency as CurrencyCode)} · Taxe {Number(item.tax_rate_bps)/100}% ({formatMoney(Number(item.tax_minor),quote.currency as CurrencyCode)})</span></span><span className="shrink-0 font-medium tabular-nums">{formatMoney(Number(item.line_total_minor),quote.currency as CurrencyCode)}</span></div>)}</div>:null}
            {canManage&&quote.status==="sent"&&!expired?<div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
              <form action={updateQuoteStatus}><input type="hidden" name="quote_id" value={quote.id}/><input type="hidden" name="new_status" value="accepted"/><Button size="sm" type="submit">Accepter</Button></form>
              <form action={updateQuoteStatus}><input type="hidden" name="quote_id" value={quote.id}/><input type="hidden" name="new_status" value="rejected"/><Button size="sm" variant="outline" type="submit">Refuser</Button></form>
              <form action={updateQuoteStatus}><input type="hidden" name="quote_id" value={quote.id}/><input type="hidden" name="new_status" value="cancelled"/><Button size="sm" variant="ghost" type="submit">Annuler</Button></form>
            </div>:null}
            {canManage&&quote.status==="accepted"&&!expired?<form action={convertQuoteToInvoice} className="mt-3 flex flex-wrap items-end gap-3 border-t pt-3"><input type="hidden" name="quote_id" value={quote.id}/><label className="grid gap-1 text-xs font-medium">Échéance de la facture<Input name="due_date" type="date" required/></label><Button size="sm" type="submit">Convertir en facture</Button></form>:null}
            {quote.status==="converted"&&quote.converted_invoice_id?<p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Ce devis a été converti en facture. Consultez le module Factures pour suivre son paiement.</p>:null}
          </div>;
        })}
      </div>}
    </CardContent></Card>
    <p className="text-xs text-muted-foreground">Un devis accepté peut être converti une seule fois en facture. La conversion est atomique et copie les lignes et les montants sans enregistrer de revenu tant que le paiement de la facture n&apos;est pas reçu.</p>
  </div>;
}
