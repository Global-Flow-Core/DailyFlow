"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const MOVEMENT_TYPES = ["opening", "purchase", "return", "adjustment"] as const;
type MovementType = (typeof MOVEMENT_TYPES)[number];

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function recordInventoryMovement(formData: FormData) {
  const context = await getActiveBusinessContext();
  if (!context.activeLocation) {
    redirect("/stock?error=no-location");
  }

  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("stock.manage")) {
    redirect("/stock?error=forbidden");
  }

  const productId = readText(formData, "product_id");
  const movementType = readText(formData, "movement_type") as MovementType;
  const supplierId = readText(formData, "supplier_id");
  const quantityRaw = readText(formData, "quantity");
  const note = readText(formData, "note");

  if (!productId || !MOVEMENT_TYPES.includes(movementType) || note.length > 500) {
    redirect("/stock?error=invalid");
  }

  const enteredQuantity = Number(quantityRaw);
  if (!Number.isFinite(enteredQuantity) || Math.abs(enteredQuantity) > 99_999_999_999) {
    redirect("/stock?error=invalid");
  }

  let quantityDelta: number;
  if (movementType === "adjustment") {
    quantityDelta = Math.round(enteredQuantity * 1000) / 1000;
  } else {
    if (enteredQuantity <= 0) {
      redirect("/stock?error=invalid");
    }
    quantityDelta = Math.round(enteredQuantity * 1000) / 1000;
  }

  if (quantityDelta === 0 || (movementType === "purchase" && !supplierId)) {
    redirect("/stock?error=invalid");
  }

  const { error } = movementType === "purchase"
    ? await context.supabase.rpc("record_supplier_inventory_purchase", {
        p_organization_id: context.activeOrganization.id,
        p_location_id: context.activeLocation.id,
        p_product_id: productId,
        p_supplier_id: supplierId,
        p_quantity: quantityDelta,
        p_note: note || null,
      })
    : await context.supabase.rpc("record_manual_inventory_movement", {
        p_organization_id: context.activeOrganization.id,
        p_location_id: context.activeLocation.id,
        p_product_id: productId,
        p_movement_type: movementType,
        p_quantity_delta: quantityDelta,
        p_note: note || null,
        p_reference_type: "manual",
        p_reference_id: null,
      });

  if (error) {
    if (error.code === "42501") {
      redirect("/stock?error=forbidden");
    }
    if (error.message.includes("insufficient_stock")) {
      redirect("/stock?error=insufficient");
    }
    if (error.code === "22023" || error.message.includes("supplier_not_available")) {
      redirect("/stock?error=invalid");
    }
    redirect("/stock?error=save");
  }

  revalidatePath("/stock");
  revalidatePath("/dashboard");
  redirect("/stock?success=movement-recorded");
}
