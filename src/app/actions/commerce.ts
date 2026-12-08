"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { parseQuantity } from "@/lib/quantity";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function recordStockMovement(formData: FormData) {
  const context = await getActiveBusinessContext();
  const location = context.activeLocation;
  if (!location) redirect("/stock?error=no-location");

  const productId = readText(formData, "product_id");
  const movementType = readText(formData, "movement_type");
  const rawQuantity = readText(formData, "quantity");
  const note = readText(formData, "note");

  if (
    !validId(productId) ||
    !["opening", "purchase", "return", "adjustment"].includes(movementType) ||
    note.length > 1000
  ) {
    redirect("/stock?error=invalid");
  }

  const quantityDelta = parseQuantity(rawQuantity, movementType === "adjustment");
  if (quantityDelta === null) redirect("/stock?error=invalid-quantity");

  const { error } = await context.supabase.rpc("record_inventory_movement", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: location.id,
    p_product_id: productId,
    p_movement_type: movementType,
    p_quantity_delta: quantityDelta,
    p_note: note || null,
    p_reference_type: "manual",
    p_reference_id: null,
  });

  if (error) {
    if (error.code === "42501") redirect("/stock?error=forbidden");
    if (error.message.includes("insufficient_stock") || error.message.includes("reserved_quantity")) {
      redirect("/stock?error=insufficient-stock");
    }
    redirect("/stock?error=save");
  }

  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/stock?success=movement");
}

export async function createSale(formData: FormData) {
  const context = await getActiveBusinessContext();
  const location = context.activeLocation;
  if (!location) redirect("/sales?error=no-location");

  const productId = readText(formData, "product_id");
  const customerId = readText(formData, "customer_id");
  const quantity = parseQuantity(readText(formData, "quantity"));

  if (!validId(productId) || quantity === null || quantity > 1_000_000 || (customerId && !validId(customerId))) {
    redirect("/sales?error=invalid");
  }

  const { data: product, error: productError } = await context.supabase
    .from("products")
    .select("id, name, sku, price_minor, track_inventory, is_active")
    .eq("organization_id", context.activeOrganization.id)
    .eq("id", productId)
    .eq("is_active", true)
    .maybeSingle();

  if (productError || !product) redirect("/sales?error=product");

  if (customerId) {
    const { data: customer, error: customerError } = await context.supabase
      .from("customers")
      .select("id")
      .eq("organization_id", context.activeOrganization.id)
      .eq("id", customerId)
      .eq("is_active", true)
      .maybeSingle();

    if (customerError || !customer) redirect("/sales?error=customer");
  }

  const unitPriceMinor = Number(product.price_minor);
  const lineTotalMinor = Math.round(quantity * unitPriceMinor);
  if (!Number.isSafeInteger(unitPriceMinor) || !Number.isSafeInteger(lineTotalMinor)) {
    redirect("/sales?error=invalid");
  }

  const { data: sale, error: saleError } = await context.supabase
    .from("sales")
    .insert({
      organization_id: context.activeOrganization.id,
      location_id: location.id,
      customer_id: customerId || null,
      currency: context.activeOrganization.base_currency,
      created_by: context.user.id,
    })
    .select("id")
    .single();

  if (saleError || !sale) {
    if (saleError?.code === "42501") redirect("/sales?error=forbidden");
    redirect("/sales?error=save");
  }

  const { error: itemError } = await context.supabase.from("sale_items").insert({
    organization_id: context.activeOrganization.id,
    location_id: location.id,
    sale_id: sale.id,
    product_id: product.id,
    product_name_snapshot: product.name,
    sku_snapshot: product.sku,
    quantity,
    unit_price_minor: unitPriceMinor,
    discount_minor: 0,
    tax_minor: 0,
    line_total_minor: lineTotalMinor,
  });

  if (itemError) redirect("/sales?error=save");

  const { error: completeError } = await context.supabase.rpc("complete_sale", {
    p_sale_id: sale.id,
  });

  if (completeError) {
    if (completeError.code === "42501") redirect("/sales?error=forbidden");
    if (completeError.message.includes("insufficient_stock")) redirect("/sales?error=stock");
    redirect("/sales?error=complete");
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/sales?success=completed");
}

export async function completeSale(formData: FormData) {
  const saleId = readText(formData, "sale_id");
  if (!validId(saleId)) redirect("/sales?error=invalid");

  const context = await getActiveBusinessContext();
  const { error } = await context.supabase.rpc("complete_sale", {
    p_sale_id: saleId,
  });

  if (error) {
    if (error.code === "42501") redirect("/sales?error=forbidden");
    if (error.message.includes("insufficient_stock")) redirect("/sales?error=stock");
    redirect("/sales?error=complete");
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/sales?success=completed");
}
