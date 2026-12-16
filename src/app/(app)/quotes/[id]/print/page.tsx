import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FinanceDocumentPrint } from "@/components/finance/finance-document-print";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import type { CurrencyCode } from "@/lib/money";

export const metadata: Metadata = { title: "Imprimer un devis" };

export default async function QuotePrintPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModuleReadPermission("quotes");
  const [{ id }, context] = await Promise.all([params, getActiveBusinessContext()]);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("finance.read")) notFound();

  const { data: quote, error } = await context.supabase.from("quotes")
    .select("id,customer_id,quote_number,status,issue_date,valid_until,currency,subtotal_minor,discount_minor,tax_minor,total_minor,notes")
    .eq("id", id).eq("organization_id", context.activeOrganization.id)
    .eq("location_id", context.activeLocation?.id ?? "").maybeSingle();
  if (error || !quote) notFound();

  const [{ data: items, error: itemsError }, customerResult] = await Promise.all([
    context.supabase.from("quote_items")
      .select("id,description,quantity,unit_price_minor,discount_minor,tax_rate_bps,tax_minor,line_total_minor")
      .eq("quote_id", quote.id).eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation?.id ?? "").order("created_at"),
    quote.customer_id
      ? context.supabase.from("customers").select("name,company_name,email,phone,address_line,city,country_code")
          .eq("id", quote.customer_id).eq("organization_id", context.activeOrganization.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (itemsError || customerResult.error) throw new Error("Impossible de charger le document financier.");

  return <FinanceDocumentPrint
    kind="Devis"
    organizationName={context.activeOrganization.name}
    documentNumber={quote.quote_number}
    issueDate={quote.issue_date}
    deadlineLabel="Valable jusqu'au :"
    deadline={quote.valid_until}
    status={quote.status === "accepted" ? "Accepté" : quote.status === "rejected" ? "Refusé" : quote.status === "cancelled" ? "Annulé" : quote.status === "converted" ? "Converti" : "Envoyé"}
    currency={quote.currency as CurrencyCode}
    customer={customerResult.data}
    items={items ?? []}
    notes={quote.notes}
    subtotal={quote.subtotal_minor}
    discount={quote.discount_minor}
    tax={quote.tax_minor}
    total={quote.total_minor}
  />;
}
