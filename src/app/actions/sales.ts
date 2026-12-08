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
