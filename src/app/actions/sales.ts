"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { currencyExponent, type CurrencyCode } from "@/lib/money";
import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

type SaleItemInput = {
  productId: string;
  quantity: number;
  discountPercent: number;
  taxPercent: number;
};

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseItems(raw: string, canAdjustPricing: boolean): SaleItemInput[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 30) {
      return null;
    }

    const items: SaleItemInput[] = [];
    for (const value of parsed) {
      if (!value || typeof value !== "object") return null;
      const record = value as Record<string, unknown>;
      if (typeof record.productId !== "string" || record.productId.length < 10) {
        return null;
      }
      const quantity = Number(record.quantity);
      if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 999999) {
        return null;
      }
      const normalizedQuantity = quantity;
      const discountPercent = Number(record.discountPercent ?? 0);
      const taxPercent = Number(record.taxPercent ?? 0);
      if (normalizedQuantity <= 0 || !Number.isFinite(discountPercent) || !Number.isFinite(taxPercent)
          || discountPercent < 0 || discountPercent > 100 || taxPercent < 0 || taxPercent > 100
          || Math.abs(discountPercent * 100 - Math.round(discountPercent * 100)) > 0.000001
          || Math.abs(taxPercent * 100 - Math.round(taxPercent * 100)) > 0.000001
          || (!canAdjustPricing && (discountPercent !== 0 || taxPercent !== 0))) return null;
      items.push({ productId: record.productId, quantity: normalizedQuantity, discountPercent, taxPercent });
    }
    return items;
  } catch {
    return null;
  }
}

export async function createSale(formData: FormData) {
  const context = await getActiveBusinessContext();
  if (!context.activeLocation) {
    redirect("/sales?error=no-location");
  }

  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("sales.create")) {
    redirect("/sales?error=forbidden");
  }

  const canAdjustPricing = permissions.has("finances.read");
  const items = parseItems(readText(formData, "items_json"), canAdjustPricing);
  if (!items) {
    redirect("/sales?error=invalid-items");
  }

  const customerId = readText(formData, "customer_id");
  const notes = readText(formData, "notes");
  if (notes.length > 500) {
    redirect("/sales?error=invalid-items");
  }

  const { error } = await context.supabase.rpc("create_sale_draft", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_customer_id: customerId || null,
    p_notes: notes || null,
    p_items: items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      discount_percent: item.discountPercent,
      tax_percent: item.taxPercent,
    })),
  });

  if (error) {
    if (error.code === "42501") {
      redirect("/sales?error=forbidden");
    }
    if (error.message.includes("customer_not_available")) {
      redirect("/sales?error=customer");
    }
    if (error.message.includes("product_not_available")) {
      redirect("/sales?error=products");
    }
    if (
      error.message.includes("invalid_") ||
      error.message.includes("empty_sale")
    ) {
      redirect("/sales?error=invalid-items");
    }
    if (error.message.includes("location_not_available")) {
      redirect("/sales?error=no-location");
    }
    redirect("/sales?error=save");
  }

  revalidatePath("/sales");
  revalidatePath("/dashboard");
  redirect("/sales?success=draft-created");
}


export async function completeSale(formData: FormData) {
  const saleId = readText(formData, "sale_id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saleId)) {
    redirect("/sales?error=invalid-items");
  }

  const context = await getActiveBusinessContext();
  if (!context.activeLocation) {
    redirect("/sales?error=no-location");
  }

  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("sales.update")) {
    redirect("/sales?error=forbidden");
  }

  const { data: sale, error: saleError } = await context.supabase
    .from("sales")
    .select("id")
    .eq("id", saleId)
    .eq("organization_id", context.activeOrganization.id)
    .eq("location_id", context.activeLocation.id)
    .eq("status", "draft")
    .maybeSingle();

  if (saleError || !sale) {
    redirect("/sales?error=invalid-items");
  }

  const { error } = await context.supabase.rpc("complete_sale", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_sale_id: sale.id,
    p_payment_amount_minor: 0,
    p_payment_method: null,
    p_payment_reference: null,
  });

  if (error) {
    if (error.code === "42501") redirect("/sales?error=forbidden");
    if (error.message.includes("stock_requires_reconciliation")) redirect("/sales?error=stock-reconcile");
    if (error.message.includes("insufficient_stock")) redirect("/sales?error=stock");
    if (error.message.includes("product_not_available")) redirect("/sales?error=products");
    if (error.message.includes("sale_not_draft")) redirect("/sales?error=already-completed");
    redirect("/sales?error=complete");
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/sales?success=sale-completed");
}


export async function recordSalePayment(formData: FormData) {
  const saleId = readText(formData, "sale_id");
  const rawAmount = readText(formData, "payment_amount");
  const paymentMethod = readText(formData, "payment_method");
  const reference = readText(formData, "payment_reference");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saleId)) {
    redirect("/sales?error=invalid-items");
  }

  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0 || reference.length > 160) {
    redirect("/sales?error=invalid-payment");
  }

  if (!["cash", "mobile_money", "bank_transfer", "card", "other"].includes(paymentMethod)) {
    redirect("/sales?error=invalid-payment");
  }

  const context = await getActiveBusinessContext();
  if (!context.activeLocation) {
    redirect("/sales?error=no-location");
  }

  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("sales.update") || !permissions.has("finances.read")) {
    redirect("/sales?error=forbidden");
  }

  // The database RPC locks the sale row and checks its remaining balance
  // atomically. Do not read financial columns from PostgREST here.
  const exponent = currencyExponent(context.activeOrganization.base_currency as CurrencyCode);
  const scaledAmount = amount * 10 ** exponent;
  const amountMinor = Math.round(scaledAmount);

  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    Math.abs(scaledAmount - amountMinor) > 0.000001
  ) {
    redirect("/sales?error=invalid-payment");
  }

  const { error } = await context.supabase.rpc("record_sale_payment", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_sale_id: saleId,
    p_amount_minor: amountMinor,
    p_payment_method: paymentMethod,
    p_payment_reference: reference || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/sales?error=forbidden");
    if (error.message.includes("payment_exceeds_balance")) redirect("/sales?error=invalid-payment");
    redirect("/sales?error=payment");
  }

  revalidatePath("/sales");
  revalidatePath("/dashboard");
  redirect("/sales?success=payment-recorded");
}


export async function voidSaleDraft(formData: FormData) {
  const saleId = readText(formData, "sale_id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saleId)) {
    redirect("/sales?error=invalid-items");
  }

  const context = await getActiveBusinessContext();
  if (!context.activeLocation) redirect("/sales?error=no-location");

  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("sales.update")) redirect("/sales?error=forbidden");

  const { error } = await context.supabase.rpc("void_sale_draft", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_sale_id: saleId,
  });

  if (error) {
    if (error.code === "42501") redirect("/sales?error=forbidden");
    if (error.message.includes("sale_not_draft")) redirect("/sales?error=already-completed");
    redirect("/sales?error=cancel");
  }

  revalidatePath("/sales");
  revalidatePath("/dashboard");
  redirect("/sales?success=sale-cancelled");
}


export async function refundCompletedSale(formData: FormData) {
  const saleId = readText(formData, "sale_id");
  const refundMethod = readText(formData, "refund_method");
  const refundReference = readText(formData, "refund_reference");
  const notes = readText(formData, "refund_notes");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saleId)
      || !["cash", "mobile_money", "bank_transfer", "card", "other"].includes(refundMethod)
      || refundReference.length > 160 || notes.length > 500) {
    redirect("/sales?error=refund-invalid");
  }

  const context = await getActiveBusinessContext();
  if (!context.activeLocation) redirect("/sales?error=no-location");

  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("sales.update") || !permissions.has("finances.read")) {
    redirect("/sales?error=forbidden");
  }

  const { error } = await context.supabase.rpc("refund_completed_sale", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_sale_id: saleId,
    p_refund_method: refundMethod,
    p_refund_reference: refundReference || null,
    p_notes: notes || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/sales?error=forbidden");
    if (error.message.includes("sale_already_refunded")) redirect("/sales?error=already-refunded");
    if (error.message.includes("sale_not_completed")) redirect("/sales?error=already-completed");
    if (error.message.includes("sale_has_no_confirmed_payment")) redirect("/sales?error=refund-unpaid");
    redirect("/sales?error=refund");
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/sales?success=sale-refunded");
}
