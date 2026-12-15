import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PrintDocumentButton } from "@/components/finance/print-document-button";
import { formatMoney, type CurrencyCode } from "@/lib/money";

type Customer = {
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  address_line: string | null;
  city: string | null;
  country_code: string | null;
} | null;

type Item = {
  id: string;
  description: string;
  quantity: number | string;
  unit_price_minor: number | string;
  discount_minor: number | string;
  tax_rate_bps: number;
  tax_minor: number | string;
  line_total_minor: number | string;
};

type Payment = {
  id: string;
  amount_minor: number | string;
  payment_method: string;
  received_at: string;
  reference: string | null;
};

type Props = {
  kind: "Facture" | "Devis";
  organizationName: string;
  documentNumber: string;
  issueDate: string;
  deadlineLabel: string;
  deadline: string;
  status: string;
  currency: CurrencyCode;
  customer: Customer;
  items: Item[];
  notes: string | null;
  subtotal: number | string;
  discount: number | string;
  tax: number | string;
  total: number | string;
  paid?: number | string;
  payments?: Payment[];
};

const date = (value: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(value + "T12:00:00"));
const paymentLabels: Record<string,string> = { cash: "Espèces", mobile_money: "Mobile Money", bank_transfer: "Virement", card: "Carte", other: "Autre" };

export function FinanceDocumentPrint(props: Props) {
  const paid = Number(props.paid ?? 0);
  const total = Number(props.total);
  const balance = total - paid;
  const customerName = props.customer?.company_name || props.customer?.name || "Client non renseigné";

  return (
    <main className="df-print-document mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-8 print:max-w-none print:space-y-5 print:p-0 print:text-black">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={props.kind === "Facture" ? "/invoices" : "/quotes"} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Retour</Link>
        <PrintDocumentButton />
      </div>
      <header className="flex flex-col justify-between gap-6 border-b pb-6 sm:flex-row print:flex-row">
        <div>
          <p className="text-sm font-semibold tracking-[0.2em] text-primary print:text-black">DAILYFLOW</p>
          <h1 className="mt-3 text-3xl font-bold">{props.kind}</h1>
          <p className="mt-1 text-sm text-muted-foreground print:text-gray-600">{props.documentNumber}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-lg font-semibold">{props.organizationName}</p>
          <p className="mt-2 text-sm text-muted-foreground print:text-gray-600">{props.kind} {props.status.toLowerCase()}</p>
          <p className="text-sm text-muted-foreground print:text-gray-600">Émis le {date(props.issueDate)}</p>
          <p className="text-sm text-muted-foreground print:text-gray-600">{props.deadlineLabel} {date(props.deadline)}</p>
        </div>
      </header>

      <section className="rounded-xl border p-4 print:rounded-none">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground print:text-gray-600">Destinataire</p>
        <p className="mt-2 font-semibold">{customerName}</p>
        {props.customer?.address_line ? <p className="text-sm">{props.customer.address_line}</p> : null}
        {[props.customer?.city, props.customer?.country_code].filter(Boolean).length ? <p className="text-sm">{[props.customer?.city, props.customer?.country_code].filter(Boolean).join(", ")}</p> : null}
        {props.customer?.email ? <p className="text-sm">{props.customer.email}</p> : null}
        {props.customer?.phone ? <p className="text-sm">{props.customer.phone}</p> : null}
      </section>

      <section className="overflow-hidden rounded-xl border print:rounded-none">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/60 print:bg-gray-100">
            <tr><th className="p-3">Désignation</th><th className="p-3 text-right">Qté</th><th className="p-3 text-right">Prix unitaire</th><th className="p-3 text-right">Remise</th><th className="p-3 text-right">Taxe</th><th className="p-3 text-right">Total</th></tr>
          </thead>
          <tbody className="divide-y">
            {props.items.map((item) => <tr key={item.id}>
              <td className="p-3 font-medium">{item.description}</td>
              <td className="p-3 text-right tabular-nums">{item.quantity}</td>
              <td className="p-3 text-right tabular-nums">{formatMoney(Number(item.unit_price_minor), props.currency)}</td>
              <td className="p-3 text-right tabular-nums">{formatMoney(Number(item.discount_minor), props.currency)}</td>
              <td className="p-3 text-right tabular-nums">{Number(item.tax_rate_bps) / 100}% · {formatMoney(Number(item.tax_minor), props.currency)}</td>
              <td className="p-3 text-right font-semibold tabular-nums">{formatMoney(Number(item.line_total_minor), props.currency)}</td>
            </tr>)}
          </tbody>
        </table>
      </section>

      <section className="ml-auto w-full max-w-sm space-y-2">
        <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">Sous-total</span><span className="tabular-nums">{formatMoney(Number(props.subtotal), props.currency)}</span></div>
        <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">Remises</span><span className="tabular-nums">− {formatMoney(Number(props.discount), props.currency)}</span></div>
        <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">Taxes</span><span className="tabular-nums">{formatMoney(Number(props.tax), props.currency)}</span></div>
        <div className="flex justify-between gap-4 border-t pt-3 text-lg font-bold"><span>Total TTC</span><span className="tabular-nums">{formatMoney(total, props.currency)}</span></div>
        {props.kind === "Facture" ? <>
          <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">Déjà réglé</span><span className="tabular-nums">{formatMoney(paid, props.currency)}</span></div>
          <div className="flex justify-between gap-4 text-base font-semibold"><span>Reste à payer</span><span className="tabular-nums">{formatMoney(balance, props.currency)}</span></div>
        </> : null}
      </section>

      {props.payments?.length ? <section className="space-y-2 border-t pt-4">
        <h2 className="font-semibold">Historique des paiements</h2>
        {props.payments.map((payment) => <div key={payment.id} className="flex flex-wrap justify-between gap-3 text-sm"><span>{date(payment.received_at)} · {paymentLabels[payment.payment_method] ?? payment.payment_method}{payment.reference ? " · " + payment.reference : ""}</span><span className="font-medium tabular-nums">{formatMoney(Number(payment.amount_minor), props.currency)}</span></div>)}
      </section> : null}
      {props.notes ? <section className="border-t pt-4"><h2 className="font-semibold">Notes et conditions</h2><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground print:text-gray-700">{props.notes}</p></section> : null}
      <footer className="border-t pt-4 text-center text-xs text-muted-foreground print:text-gray-500">Document généré avec DailyFlow · {props.organizationName}</footer>
    </main>
  );
}
