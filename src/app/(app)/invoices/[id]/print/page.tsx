import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FinanceDocumentPrint } from "@/components/finance/finance-document-print";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import type { CurrencyCode } from "@/lib/money";

export const metadata: Metadata = { title: "Imprimer une facture" };

export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModuleReadPermission("invoices");
  const [{ id }, context] = await Promise.all([params, getActiveBusinessContext()]);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("finance.read")) notFound();

  const { data: invoice, error } = await context.supabase.from("invoices")
    .select("id,customer_id,invoice_number,status,issue_date,due_date,currency,subtotal_minor,discount_minor,tax_minor,total_minor,paid_minor,notes")
    .eq("id", id).eq("organization_id", context.activeOrganization.id)
    .eq("location_id", context.activeLocation?.id ?? "").maybeSingle();
  if (error || !invoice) notFound();

  const [{ data: items, error: itemsError }, { data: payments, error: paymentsError }, customerResult] = await Promise.all([
    context.supabase.from("invoice_items")
      .select("id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor")
      .eq("invoice_id", invoice.id).eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation?.id ?? "").order("created_at"),
    context.supabase.from("invoice_payments")
      .select("id,amount_minor,payment_method,received_at,reference")
      .eq("invoice_id", invoice.id).eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation?.id ?? "").order("received_at"),
    invoice.customer_id
      ? context.supabase.from("customers").select("name,company_name,email,phone,address_line,city,country_code")
          .eq("id", invoice.customer_id).eq("organization_id", context.activeOrganization.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (itemsError || paymentsError || customerResult.error) throw new Error("Impossible de charger le document financier.");

  return <FinanceDocumentPrint
    kind="Facture"
    organizationName={context.activeOrganization.name}
    documentNumber={invoice.invoice_number}
    issueDate={invoice.issue_date}
    deadlineLabel="Échéance :"
    deadline={invoice.due_date}
    status={invoice.status === "paid" ? "Payée" : invoice.status === "partially_paid" ? "Partiellement payée" : invoice.status === "cancelled" ? "Annulée" : "Envoyée"}
    currency={invoice.currency as CurrencyCode}
    customer={customerResult.data}
    items={items ?? []}
    notes={invoice.notes}
    subtotal={invoice.subtotal_minor}
    discount={invoice.discount_minor}
    tax={invoice.tax_minor}
    total={invoice.total_minor}
    paid={invoice.paid_minor}
    payments={payments ?? []}
  />;
}
