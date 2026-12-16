import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, FileText } from "lucide-react";

import { createInvoice, recordInvoicePayment, createInvoiceCreditNote, recordInvoiceRefund } from "@/app/actions/finance";
import { DocumentItemsEditor } from "@/components/finance/document-items-editor";
import { CancelInvoiceButton } from "@/components/finance/cancel-invoice-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Factures" };
type PageProps = { searchParams?: Promise<{ success?: string; error?: string; status?: string; from?: string; to?: string; q?: string }> };
const errors: Record<string,string> = {
  "no-location":"Sélectionnez d'abord un établissement.",
  forbidden:"Votre rôle ne permet pas de gérer les factures.",
  currency:"La devise de l'entreprise n'est pas prise en charge.",
  invalid:"Vérifiez les informations, les dates et le montant.",
  save:"La facture n'a pas pu être créée. Réessayez.",
  "invalid-payment":"Vérifiez le montant et la date : un paiement ne peut pas précéder l’émission de la facture ni être daté dans le futur.",
  "payment-save":"Le paiement n'a pas pu être enregistré.",
  "not-cancellable":"Seules les factures non réglées peuvent être annulées.",
  "cancel-save":"La facture n'a pas pu être annulée. Réessayez.",
  "invalid-credit-note":"Vérifiez le montant, le motif et la date de l'avoir.",
  "credit-note-invalid":"La date ou le montant de l'avoir n&apos;est pas compatible avec la facture.",
  "credit-note-save":"L'avoir n'a pas pu être créé.",
  "invalid-refund":"Vérifiez le montant et les informations du remboursement.",
  "refund-invalid":"La date ou le montant du remboursement n&apos;est pas compatible avec l'avoir et les règlements.",
  "refund-save":"Le remboursement n'a pas pu être enregistré.",
};
const paymentLabels: Record<string,string> = { cash:"Espèces", mobile_money:"Mobile Money", bank_transfer:"Virement", card:"Carte", other:"Autre" };
const statusLabels: Record<string,string> = { sent:"Envoyée", partially_paid:"Partiellement payée", paid:"Payée", cancelled:"Annulée", credited:"Soldée par avoir" };

export default async function InvoicesPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("invoices");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(context.supabase,context.activeOrganization.id,context.user.id);
  const canRead = permissions.has("finance.read");
  const canManage = permissions.has("finance.manage");
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  if (!canRead) return <Card><CardContent className="p-6"><Badge variant="outline">Accès limité</Badge><p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de consulter les factures.</p></CardContent></Card>;
  if (!context.activeLocation) return <div className="space-y-6"><PageHeader title="Factures" description="Créez et suivez les factures clients."/><Card><CardContent className="p-6 text-center"><p className="text-sm font-medium">Aucun établissement sélectionné</p><Link href="/locations" className="mt-3 inline-block text-sm text-primary hover:underline">Voir les établissements</Link></CardContent></Card></div>;

  const validFilterDate = (value?: string) => { if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(value + "T00:00:00.000Z"); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; };
  const filterFrom = validFilterDate(params.from) ? params.from! : "";
  const filterTo = validFilterDate(params.to) ? params.to! : "";
  const todayParts = new Intl.DateTimeFormat("en-US", { timeZone: context.activeOrganization.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const todayValues = Object.fromEntries(todayParts.map((part) => [part.type, part.value]));
  const today = `${todayValues.year}-${todayValues.month}-${todayValues.day}`;
  const filterStatus = ["sent","partially_paid","paid","cancelled","credited","overdue"].includes(params.status ?? "") ? params.status! : "";
  const filterQuery = (params.q ?? "").trim().slice(0, 80);
  let invoiceQuery = context.supabase.from("invoices").select("id,customer_id,invoice_number,status,issue_date,due_date,currency,subtotal_minor,discount_minor,tax_minor,total_minor,paid_minor,notes,created_at")
    .eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id);
  if (filterFrom) invoiceQuery = invoiceQuery.gte("issue_date",filterFrom);
  if (filterTo) invoiceQuery = invoiceQuery.lte("issue_date",filterTo);
  if (filterStatus === "overdue") invoiceQuery = invoiceQuery.in("status",["sent","partially_paid"]).lt("due_date",today);
  else if (filterStatus) invoiceQuery = invoiceQuery.eq("status",filterStatus);
  if (filterQuery) invoiceQuery = invoiceQuery.ilike("invoice_number", `%${filterQuery}%`);
  const [{data: invoicesData,error}, {data: customersData}] = await Promise.all([
    invoiceQuery.order("issue_date",{ascending:false}).order("created_at",{ascending:false}).limit(200),
    context.supabase.from("customers").select("id,name,company_name").eq("organization_id",context.activeOrganization.id).eq("is_active",true).order("name").limit(500),
  ]);
  if (error) throw new Error("Impossible de charger les factures.");
  const invoices = invoicesData ?? [];
  const customers = customersData ?? [];
  const invoiceIds = invoices.map(item=>item.id);
  const [{data: itemRows,error:itemError},{data: paymentRows,error:paymentError},{data: auditRows,error:auditError},{data: creditRows,error:creditError},{data: refundRows,error:refundError}] = invoiceIds.length ? await Promise.all([
    context.supabase.from("invoice_items").select("id,invoice_id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).in("invoice_id",invoiceIds),
    context.supabase.from("invoice_payments").select("id,invoice_id,amount_minor,currency,payment_method,received_at,reference").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).in("invoice_id",invoiceIds).order("received_at",{ascending:false}),
    context.supabase.from("invoice_audit_events").select("id,invoice_id,action,actor_id,previous_values,new_values,created_at").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).in("invoice_id",invoiceIds).order("created_at",{ascending:false}),
    context.supabase.from("invoice_credit_notes").select("id,invoice_id,credit_note_number,amount_minor,reason,issued_on,created_at").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).in("invoice_id",invoiceIds).order("issued_on",{ascending:false}),
    context.supabase.from("invoice_refunds").select("id,invoice_id,credit_note_id,amount_minor,payment_method,reference,refunded_at,created_at").eq("organization_id",context.activeOrganization.id).eq("location_id",context.activeLocation.id).in("invoice_id",invoiceIds).order("refunded_at",{ascending:false}),
  ]) : [{data:[],error:null},{data:[],error:null},{data:[],error:null},{data:[],error:null},{data:[],error:null}];
  if (itemError || paymentError || auditError || creditError || refundError) throw new Error("Impossible de charger les détails des factures.");
  const customerNames = new Map(customers.map(customer=>[customer.id,customer.company_name || customer.name]));
  const itemsByInvoice = new Map<string,typeof itemRows>();
  for (const item of itemRows ?? []) itemsByInvoice.set(item.invoice_id,[...(itemsByInvoice.get(item.invoice_id) ?? []),item]);
  const paymentsByInvoice = new Map<string,typeof paymentRows>();
  for (const payment of paymentRows ?? []) paymentsByInvoice.set(payment.invoice_id,[...(paymentsByInvoice.get(payment.invoice_id) ?? []),payment]);
  const auditByInvoice = new Map<string,typeof auditRows>();
  for (const event of auditRows ?? []) auditByInvoice.set(event.invoice_id,[...(auditByInvoice.get(event.invoice_id) ?? []),event]);
  const creditsByInvoice = new Map<string,typeof creditRows>();
  for (const note of creditRows ?? []) creditsByInvoice.set(note.invoice_id,[...(creditsByInvoice.get(note.invoice_id) ?? []),note]);
  const refundsByInvoice = new Map<string,typeof refundRows>();
  for (const refund of refundRows ?? []) refundsByInvoice.set(refund.invoice_id,[...(refundsByInvoice.get(refund.invoice_id) ?? []),refund]);
  const totalInvoiced = invoices.reduce((sum,item)=>sum+Number(item.total_minor),0);
  const totalDue = invoices.reduce((sum,item)=>sum+(item.status==="cancelled"?0:Math.max(0,Number(item.total_minor)-(creditsByInvoice.get(item.id)??[]).reduce((n,x)=>n+Number(x.amount_minor),0)-Number(item.paid_minor)+(refundsByInvoice.get(item.id)??[]).reduce((n,x)=>n+Number(x.amount_minor),0))),0);
  return <div className="space-y-6">
    <PageHeader title="Factures" description={"Facturation et paiements clients — "+context.activeLocation.name} badge={<Badge variant="info">Données réelles</Badge>} actions={<Link href="/finances" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">Finances <ArrowUpRight className="size-4"/></Link>}/>
    {params.success==="created" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La facture a été créée et numérotée.</p> : null}
    {params.success==="payment" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le paiement a été enregistré.</p> : null}
    {params.success==="cancelled" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La facture non réglée a été annulée et l&apos;opération inscrite dans l&apos;historique d&apos;audit.</p> : null}
    {params.success==="credit-note" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">L&apos;avoir a été créé et déduit du montant de la facture.</p> : null}
    {params.success==="refund" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le remboursement a été enregistré.</p> : null}
    {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}
    <div className="grid gap-4 sm:grid-cols-3">
      <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Factures affichées</p><p className="mt-1 text-2xl font-semibold tabular-nums">{invoices.length}</p></CardContent></Card>
      <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Total facturé</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(totalInvoiced,currency)}</p></CardContent></Card>
      <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Reste à encaisser</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(totalDue,currency)}</p></CardContent></Card>
    </div>

    {canManage ? <Card><CardHeader><CardTitle className="text-base">Créer une facture</CardTitle><CardDescription>La facture est émise dès sa création. Le numéro est attribué automatiquement pour l&apos;établissement.</CardDescription></CardHeader><CardContent>
      <form action={createInvoice} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-medium">Client (facultatif)<select name="customer_id" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Client non renseigné</option>{customers.map(customer=><option key={customer.id} value={customer.id}>{customer.company_name || customer.name}</option>)}</select></label>
        <DocumentItemsEditor currency={currency} documentLabel="facture" />
        <label className="grid gap-1.5 text-sm font-medium">Date d&apos;émission *<Input name="issue_date" type="date" required/></label>
        <label className="grid gap-1.5 text-sm font-medium">Date d&apos;échéance *<Input name="due_date" type="date" required/></label>
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2 xl:col-span-3">Notes<Input name="notes" maxLength={1000} placeholder="Conditions ou précisions facultatives"/></label>
        <div className="sm:col-span-2 xl:col-span-3"><Button type="submit">Créer et émettre la facture</Button></div>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">Les montants définitifs, remises et taxes sont recalculés et validés par le serveur avant émission.</p>
    </CardContent></Card> : null}

    <Card><CardHeader><CardTitle className="text-base">Filtrer les factures</CardTitle><CardDescription>Recherchez par numéro, statut et période d’émission.</CardDescription></CardHeader><CardContent>
      <form method="get" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="grid gap-1.5 text-sm font-medium">Numéro<Input name="q" maxLength={80} defaultValue={filterQuery} placeholder="N° de document"/></label>
        <label className="grid gap-1.5 text-sm font-medium">Statut<select name="status" defaultValue={filterStatus} className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Tous</option><option value="sent">Envoyée</option><option value="partially_paid">Partiellement payée</option><option value="paid">Payée</option><option value="cancelled">Annulée</option><option value="credited">Soldée par avoir</option><option value="overdue">En retard</option></select></label>
        <label className="grid gap-1.5 text-sm font-medium">Du<Input name="from" type="date" defaultValue={filterFrom}/></label>
        <label className="grid gap-1.5 text-sm font-medium">Au<Input name="to" type="date" defaultValue={filterTo}/></label>
        <div className="flex items-end gap-2"><Button type="submit">Appliquer</Button><Link href="/invoices" className="inline-flex h-10 items-center rounded-md border px-3 text-sm">Effacer</Link></div>
      </form>
    </CardContent></Card>
    <Card><CardHeader><CardTitle className="text-base">Historique des factures</CardTitle><CardDescription>{invoices.length} facture(s) affichée(s), maximum 200 pour cet établissement.</CardDescription></CardHeader><CardContent>
      {invoices.length===0 ? <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center"><FileText className="mb-2 size-6 text-muted-foreground"/><p className="text-sm font-medium">Aucune facture</p><p className="mt-1 text-xs text-muted-foreground">Les factures créées apparaîtront ici.</p></div> : <div className="space-y-4">
        {invoices.map(invoice=>{
          const total=Number(invoice.total_minor);
          const invoiceCredits=creditsByInvoice.get(invoice.id)??[];
          const invoiceRefunds=refundsByInvoice.get(invoice.id)??[];
          const creditTotal=invoiceCredits.reduce((sum,note)=>sum+Number(note.amount_minor),0);
          const refundedTotal=invoiceRefunds.reduce((sum,refund)=>sum+Number(refund.amount_minor),0);
          const paid=Number(invoice.paid_minor)-refundedTotal;
          const adjustedTotal=total-creditTotal;
          const balance=invoice.status==="cancelled"?0:Math.max(0,adjustedTotal-paid);
          const refundable=Math.max(0,Number(invoice.paid_minor)-adjustedTotal-refundedTotal);
          const overdue=invoice.status!=="paid"&&invoice.status!=="cancelled"&&invoice.status!=="credited"&&invoice.due_date<today;
          const invoiceItems=itemsByInvoice.get(invoice.id)??[];
          const payments=paymentsByInvoice.get(invoice.id)??[];
          const auditEvents=auditByInvoice.get(invoice.id)??[];
          return <div key={invoice.id} className="rounded-xl border bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div><div className="flex flex-wrap items-center gap-2"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{invoice.invoice_number}</p><Link href={`/invoices/${invoice.id}/print`} className="text-xs font-medium text-primary hover:underline">PDF</Link></div><Badge variant={invoice.status==="paid"?"default":overdue?"destructive":"outline"}>{overdue?"En retard":statusLabels[invoice.status]??invoice.status}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{invoice.customer_id?customerNames.get(invoice.customer_id)??"Client":"Client non renseigné"}</p><p className="mt-1 text-xs text-muted-foreground">Émise le {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(invoice.issue_date+"T12:00:00"))} · Échéance {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(invoice.due_date+"T12:00:00"))}</p></div>
              <div className="sm:text-right"><p className="text-lg font-semibold tabular-nums">{formatMoney(total,invoice.currency as CurrencyCode)}</p><p className="text-xs text-muted-foreground">Payé : {formatMoney(paid,invoice.currency as CurrencyCode)}</p><p className="text-xs text-muted-foreground">Reste : {formatMoney(balance,invoice.currency as CurrencyCode)}</p></div>
            </div>
            {invoiceItems.length ? <div className="mt-3 space-y-1 border-t pt-3">{invoiceItems.map(item=><div key={item.id} className="flex justify-between gap-3 text-sm"><span className="min-w-0"><span className="block">{item.description} × {item.quantity}</span><span className="block text-xs text-muted-foreground">PU {formatMoney(Number(item.unit_price_minor),invoice.currency as CurrencyCode)} · Remise {formatMoney(Number(item.discount_minor),invoice.currency as CurrencyCode)} · Taxe {Number(item.tax_rate_bps)/100}% ({formatMoney(Number(item.tax_minor),invoice.currency as CurrencyCode)})</span></span><span className="shrink-0 font-medium tabular-nums">{formatMoney(Number(item.line_total_minor),invoice.currency as CurrencyCode)}</span></div>)}</div> : null}
            {payments.length ? <div className="mt-3 border-t pt-3"><p className="mb-2 text-xs font-medium text-muted-foreground">Paiements enregistrés</p>{payments.map(payment=><div key={payment.id} className="flex flex-wrap justify-between gap-2 py-1 text-xs"><span>{new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(payment.received_at+"T12:00:00"))} · {paymentLabels[payment.payment_method]??payment.payment_method}{payment.reference?" · "+payment.reference:""}</span><span className="font-medium tabular-nums">{formatMoney(Number(payment.amount_minor),payment.currency as CurrencyCode)}</span></div>)}</div>:null}
            {auditEvents.length ? <div className="mt-3 border-t pt-3"><p className="mb-1 text-xs font-medium text-muted-foreground">Historique d&apos;audit</p>{auditEvents.map(event=><details key={event.id} className="rounded-md bg-muted/30 px-3 py-2 text-xs"><summary className="cursor-pointer font-medium">{event.action==="cancelled"?"Facture annulée":event.action==="credit_note_issued"?"Avoir émis":event.action==="refund_recorded"?"Remboursement enregistré":event.action} · {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(event.created_at))}</summary><div className="mt-2 grid gap-2 sm:grid-cols-2"><div><p className="mb-1 font-semibold text-muted-foreground">Avant</p><pre className="overflow-x-auto whitespace-pre-wrap break-words rounded bg-background p-2">{JSON.stringify(event.previous_values,null,2)}</pre></div><div><p className="mb-1 font-semibold text-muted-foreground">Après</p><pre className="overflow-x-auto whitespace-pre-wrap break-words rounded bg-background p-2">{JSON.stringify(event.new_values,null,2)}</pre></div></div><p className="mt-2 text-muted-foreground">Auteur : {event.actor_id ? event.actor_id.slice(0,8) : "compte supprimé"}</p></details>)}</div> : null}
            {invoiceCredits.length ? <div className="mt-3 border-t pt-3"><p className="mb-1 text-xs font-medium text-muted-foreground">Avoirs émis</p>{invoiceCredits.map(note=><div key={note.id} className="flex flex-wrap justify-between gap-2 py-1 text-xs"><span>{note.credit_note_number} · {note.reason} · {new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(note.issued_on+"T12:00:00"))} · <Link href={`/invoices/${invoice.id}/credit-notes/${note.id}/print`} className="font-medium text-primary hover:underline">Imprimer l&apos;avoir</Link></span><span className="font-medium tabular-nums">−{formatMoney(Number(note.amount_minor),invoice.currency as CurrencyCode)}</span></div>)}</div> : null}
            {invoiceRefunds.length ? <div className="mt-3 border-t pt-3"><p className="mb-1 text-xs font-medium text-muted-foreground">Remboursements effectués</p>{invoiceRefunds.map(refund=><div key={refund.id} className="flex flex-wrap justify-between gap-2 py-1 text-xs"><span>{new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium"}).format(new Date(refund.refunded_at+"T12:00:00"))} · {paymentLabels[refund.payment_method]??refund.payment_method}{refund.reference?" · "+refund.reference:""}</span><span className="font-medium tabular-nums">−{formatMoney(Number(refund.amount_minor),invoice.currency as CurrencyCode)}</span></div>)}</div> : null}
            {canManage&&invoice.status!=="cancelled"&&creditTotal<total ? <form action={createInvoiceCreditNote} className="mt-3 grid gap-2 border-t pt-3 sm:grid-cols-3"><input type="hidden" name="invoice_id" value={invoice.id}/><label className="grid gap-1 text-xs font-medium">Montant de l&apos;avoir ({invoice.currency})<Input name="amount" type="number" min="0.01" max={(total-creditTotal)/(invoice.currency==="XOF"||invoice.currency==="XAF"?1:100)} step={invoice.currency==="XOF"||invoice.currency==="XAF"?"1":"0.01"} required/></label><label className="grid gap-1 text-xs font-medium">Date de l&apos;avoir<Input name="issued_on" type="date" defaultValue={today} required/></label><label className="grid gap-1 text-xs font-medium">Motif<Input name="reason" minLength={3} maxLength={500} placeholder="Retour, erreur, remise…" required/></label><div className="sm:col-span-3"><Button type="submit" size="sm" variant="outline">Émettre un avoir</Button></div></form> : null}
            {canManage&&refundable>0&&invoiceCredits.length ? <form action={recordInvoiceRefund} className="mt-3 grid gap-2 border-t pt-3 sm:grid-cols-2 xl:grid-cols-4"><input type="hidden" name="invoice_id" value={invoice.id}/><label className="grid gap-1 text-xs font-medium">Avoir à rembourser<select name="credit_note_id" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">{invoiceCredits.filter(note=>Number(note.amount_minor)>(invoiceRefunds.filter(refund=>refund.credit_note_id===note.id).reduce((sum,refund)=>sum+Number(refund.amount_minor),0))).map(note=><option key={note.id} value={note.id}>{note.credit_note_number} · {formatMoney(Number(note.amount_minor),invoice.currency as CurrencyCode)}</option>)}</select></label><label className="grid gap-1 text-xs font-medium">Montant remboursé ({invoice.currency})<Input name="amount" type="number" min="0.01" max={refundable/(invoice.currency==="XOF"||invoice.currency==="XAF"?1:100)} step={invoice.currency==="XOF"||invoice.currency==="XAF"?"1":"0.01"} required/></label><label className="grid gap-1 text-xs font-medium">Mode<select name="payment_method" defaultValue="mobile_money" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Virement</option><option value="card">Carte</option><option value="other">Autre</option></select></label><label className="grid gap-1 text-xs font-medium">Date<Input name="refunded_at" type="date" defaultValue={today} required/></label><label className="grid gap-1 text-xs font-medium sm:col-span-2 xl:col-span-4">Référence<Input name="reference" maxLength={160}/></label><div className="sm:col-span-2 xl:col-span-4"><Button type="submit" size="sm" variant="outline">Enregistrer le remboursement</Button></div></form> : null}
            {canManage&&invoice.status==="sent"&&paid===0&&creditTotal===0 ? <div className="mt-3 flex justify-end border-t pt-3"><CancelInvoiceButton invoiceId={invoice.id}/></div> : null}
            {canManage&&balance>0&&invoice.status!=="cancelled" ? <form action={recordInvoicePayment} className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 xl:grid-cols-4">
              <input type="hidden" name="invoice_id" value={invoice.id}/>
              <label className="grid gap-1 text-xs font-medium">Montant reçu ({invoice.currency})<Input name="amount" type="number" min="0.01" max={balance/(invoice.currency==="XOF"||invoice.currency==="XAF"?1:100)} step={invoice.currency==="XOF"||invoice.currency==="XAF"?"1":"0.01"} required/></label>
              <label className="grid gap-1 text-xs font-medium">Mode de paiement<select name="payment_method" defaultValue="cash" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Virement</option><option value="card">Carte</option><option value="other">Autre</option></select></label>
              <label className="grid gap-1 text-xs font-medium">Date de réception<Input name="received_at" type="date" required/></label>
              <label className="grid gap-1 text-xs font-medium">Référence<Input name="reference" maxLength={160} placeholder="Référence"/></label>
              <div className="sm:col-span-2 xl:col-span-4"><Button type="submit" size="sm">Enregistrer un paiement</Button></div>
            </form>:null}
          </div>;
        })}
      </div>}
    </CardContent></Card>
    <p className="text-xs text-muted-foreground">Les factures et leurs encaissements sont suivis séparément des ventes du point de vente. Les encaissements de factures ne sont pas automatiquement ajoutés au chiffre d&apos;affaires des ventes afin d&apos;éviter tout double comptage.</p>
  </div>;
}
