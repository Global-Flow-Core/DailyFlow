"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

type SaleItemInput = {
  productId: string;
  quantity: number;
};

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseItems(raw: string): SaleItemInput[] | null {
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
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 999999) {
        return null;
      }
      const normalizedQuantity = Math.round(quantity * 1000) / 1000;
      if (normalizedQuantity <= 0) return null;
      items.push({ productId: record.productId, quantity: normalizedQuantity });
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
  if (!permissions.has("sales.manage")) {
    redirect("/sales?error=forbidden");
  }

  const items = parseItems(readText(formData, "items_json"));
  if (!items) {
    redirect("/sales?error=invalid-items");
  }

  const productIds = [...new Set(items.map((item) => item.productId))];
  const { data: products, error: productsError } = await context.supabase
    .from("products")
    .select("id, name, sku, price_minor")
    .eq("organization_id", context.activeOrganization.id)
    .eq("is_active", true)
    .in("id", productIds);

  if (productsError || !products || products.length !== productIds.length) {
    redirect("/sales?error=products");
  }

  const productById = new Map(products.map((product) => [product.id, product]));
  const saleLines = items.map((item) => {
    const product = productById.get(item.productId);
    if (!product) {
      redirect("/sales?error=products");
    }
    const unitPriceMinor = Number(product.price_minor);
    const lineTotalMinor = Math.round(unitPriceMinor * item.quantity);
    if (
      !Number.isSafeInteger(unitPriceMinor) ||
      unitPriceMinor < 0 ||
      !Number.isSafeInteger(lineTotalMinor) ||
      lineTotalMinor < 0
    ) {
      redirect("/sales?error=invalid-items");
    }
    return {
      product_id: product.id,
      product_name_snapshot: product.name,
      sku_snapshot: product.sku,
      quantity: item.quantity,
      unit_price_minor: unitPriceMinor,
      discount_minor: 0,
      tax_minor: 0,
      line_total_minor: lineTotalMinor,
    };
  });

  const subtotalMinor = saleLines.reduce((total, line) => total + line.line_total_minor, 0);
  if (!Number.isSafeInteger(subtotalMinor) || subtotalMinor < 0) {
    redirect("/sales?error=invalid-items");
  }

  const customerId = readText(formData, "customer_id");
  if (customerId) {
    const { data: customer, error: customerError } = await context.supabase
      .from("customers")
      .select("id")
      .eq("organization_id", context.activeOrganization.id)
      .eq("id", customerId)
      .eq("is_active", true)
      .maybeSingle();
    if (customerError || !customer) {
      redirect("/sales?error=customer");
    }
  }
  const notes = readText(formData, "notes");
  if (notes.length > 500) {
    redirect("/sales?error=invalid-items");
  }

  const currency = context.activeOrganization.base_currency;
  if (!/^[A-Z]{3}$/.test(currency)) {
    redirect("/sales?error=currency");
  }

  const { data: sale, error: saleError } = await context.supabase
    .from("sales")
    .insert({
      organization_id: context.activeOrganization.id,
      location_id: context.activeLocation.id,
      customer_id: customerId || null,
      status: "draft",
      currency,
      subtotal_minor: subtotalMinor,
      discount_minor: 0,
      tax_minor: 0,
      total_minor: subtotalMinor,
      paid_minor: 0,
      notes: notes || null,
      sold_at: new Date().toISOString(),
      created_by: context.user.id,
    })
    .select("id")
    .single();

  if (saleError || !sale) {
    if (saleError?.code === "42501") {
      redirect("/sales?error=forbidden");
    }
    redirect("/sales?error=save");
  }

  const saleItems = saleLines.map((line) => ({
    organization_id: context.activeOrganization.id,
    location_id: context.activeLocation.id,
    sale_id: sale.id,
    ...line,
  }));

  const { error: itemsError } = await context.supabase.from("sale_items").insert(saleItems);
  if (itemsError) {
    await context.supabase
      .from("sales")
      .update({ status: "voided" })
      .eq("id", sale.id)
      .eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation.id);
    redirect("/sales?error=items");
  }

  const { error: completionError } = await context.supabase.rpc("complete_sale", {
    p_sale_id: sale.id,
  });

  if (completionError) {
    if (completionError.code === "42501") {
      redirect("/sales?error=forbidden");
    }
    if (completionError.message.includes("insufficient_stock")) {
      redirect("/sales?error=stock");
    }
    if (completionError.message.includes("sale_price_or_adjustment_not_allowed")) {
      redirect("/sales?error=price");
    }
    redirect("/sales?error=complete");
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/sales?success=sale-completed");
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
  if (!permissions.has("sales.manage")) {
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
    p_sale_id: sale.id,
  });

  if (error) {
    if (error.code === "42501") redirect("/sales?error=forbidden");
    if (error.message.includes("insufficient_stock")) redirect("/sales?error=stock");
    if (error.message.includes("sale_price_or_adjustment_not_allowed")) redirect("/sales?error=price");
    redirect("/sales?error=complete");
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/sales?success=sale-completed");
}
