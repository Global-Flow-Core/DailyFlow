import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";

import { PrintDocumentButton } from "@/components/finance/print-document-button";
import { Badge } from "@/components/ui/badge";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Imprimer un avoir" };

const date = (value: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(value + "T12:00:00"));

export default async function CreditNotePrintPage({ params }: { params: Promise<{ id: string; creditNoteId: string }> }) {
  await requireModuleReadPermission("invoices");
  const [{ id, creditNoteId }, context] = await Promise.all([params, getActiveBusinessContext()]);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("finance.read") || !context.activeLocation) notFound();

  const [{ data: invoice, error: invoiceError }, { data: creditNote, error: creditError }] = await Promise.all([
    context.supabase.from("invoices")
      .select("id,customer_id,invoice_number,issue_date,currency,total_minor")
      .eq("id", id).eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation.id).maybeSingle(),
    context.supabase.from("invoice_credit_notes")
      .select("id,invoice_id,credit_note_number,amount_minor,reason,issued_on,created_at")
      .eq("id", creditNoteId).eq("invoice_id", id)
      .eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation.id).maybeSingle(),
  ]);
  if (invoiceError || creditError || !invoice || !creditNote) notFound();

  const [{ data: customer, error: customerError }, { data: previousCredits, error: creditsError }] = await Promise.all([
    invoice.customer_id
      ? context.supabase.from("customers").select("name,company_name,email,phone,address_line,city,country_code")
          .eq("id", invoice.customer_id).eq("organization_id", context.activeOrganization.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    context.supabase.from("invoice_credit_notes").select("amount_minor")
      .eq("invoice_id", invoice.id).eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation.id).lte("issued_on", creditNote.issued_on),
  ]);
  if (customerError || creditsError) throw new Error("Impossible de charger l'avoir.");
  const totalCredits = (previousCredits ?? []).reduce((sum, note) => sum + Number(note.amount_minor), 0);
  const customerName = customer?.company_name || customer?.name || "Client non renseigné";

  return (
    <main className="df-print-document mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-8 print:max-w-none print:space-y-5 print:p-0 print:text-black">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/invoices" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Retour aux factures</Link>
        <PrintDocumentButton />
      </div>
      <header className="flex flex-col justify-between gap-6 border-b pb-6 sm:flex-row print:flex-row">
        <div>
          <p className="text-sm font-semibold tracking-[0.2em] text-primary print:text-black">DAILYFLOW</p>
          <h1 className="mt-3 text-3xl font-bold">Avoir</h1>
          <p className="mt-1 text-sm text-muted-foreground print:text-gray-600">{creditNote.credit_note_number}</p>
          <Badge variant="outline" className="mt-3">Document d&apos;ajustement</Badge>
        </div>
        <div className="sm:text-right">
          <p className="text-lg font-semibold">{context.activeOrganization.name}</p>
          <p className="mt-2 text-sm text-muted-foreground print:text-gray-600">Émis le {date(creditNote.issued_on)}</p>
          <p className="text-sm text-muted-foreground print:text-gray-600">Facture d&apos;origine : {invoice.invoice_number}</p>
          <p className="text-sm text-muted-foreground print:text-gray-600">Facture émise le {date(invoice.issue_date)}</p>
        </div>
      </header>
      <section className="rounded-xl border p-4 print:rounded-none">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground print:text-gray-600">Destinataire</p>
        <p className="mt-2 font-semibold">{customerName}</p>
        {customer?.address_line ? <p className="text-sm">{customer.address_line}</p> : null}
        {[customer?.city, customer?.country_code].filter(Boolean).length ? <p className="text-sm">{[customer?.city, customer?.country_code].filter(Boolean).join(", ")}</p> : null}
        {customer?.email ? <p className="text-sm">{customer.email}</p> : null}
        {customer?.phone ? <p className="text-sm">{customer.phone}</p> : null}
      </section>
      <section className="rounded-xl border p-5 print:rounded-none">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground print:text-gray-600">Motif de l&apos;avoir</p>
        <p className="mt-2 whitespace-pre-wrap text-sm">{creditNote.reason}</p>
        <div className="mt-6 flex items-end justify-between gap-4 border-t pt-4">
          <div><p className="text-sm text-muted-foreground">Montant de l&apos;avoir</p><p className="mt-1 text-xs text-muted-foreground">Déduit de la facture d&apos;origine</p></div>
          <p className="text-2xl font-bold tabular-nums">−{formatMoney(Number(creditNote.amount_minor), invoice.currency as CurrencyCode)}</p>
        </div>
      </section>
      <section className="ml-auto w-full max-w-sm space-y-2">
        <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">Total de la facture initiale</span><span className="tabular-nums">{formatMoney(Number(invoice.total_minor), invoice.currency as CurrencyCode)}</span></div>
        <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">Total des avoirs émis</span><span className="tabular-nums">−{formatMoney(totalCredits, invoice.currency as CurrencyCode)}</span></div>
        <div className="flex justify-between gap-4 border-t pt-3 text-base font-bold"><span>Montant net après avoirs</span><span className="tabular-nums">{formatMoney(Math.max(0, Number(invoice.total_minor) - totalCredits), invoice.currency as CurrencyCode)}</span></div>
      </section>
      <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground print:bg-transparent print:p-0">Cet avoir réduit le montant dû au titre de la facture d&apos;origine. Un remboursement effectif au client, s&apos;il y a lieu, est enregistré séparément dans l&apos;historique des remboursements.</p>
      <footer className="border-t pt-4 text-center text-xs text-muted-foreground print:text-gray-500">Document généré avec DailyFlow · {context.activeOrganization.name}</footer>
    </main>
  );
}
