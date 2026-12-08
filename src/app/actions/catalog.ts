"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { parseMoneyToMinor, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function createCategory(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const parentId = String(formData.get("parentId") ?? "").trim();

  if (name.length < 1 || name.length > 120 || description.length > 1000 || (parentId && !validId(parentId))) {
    redirect("/categories?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const { error } = await context.supabase.from("product_categories").insert({
    organization_id: context.activeOrganization.id,
    name,
    description: description || null,
    parent_id: parentId || null,
    created_by: context.user.id,
  });

  if (error?.code === "23505") redirect("/categories?error=duplicate");
  if (error?.code === "42501") redirect("/categories?error=forbidden");
  if (error?.code === "23503") redirect("/categories?error=invalid");
  if (error) redirect("/categories?error=save");

  revalidatePath("/categories");
  revalidatePath("/products");
  redirect("/categories?created=1");
}

export async function setCategoryActive(formData: FormData) {
  const categoryId = String(formData.get("categoryId") ?? "");
  const isActive = String(formData.get("isActive") ?? "") === "true";
  if (!validId(categoryId)) redirect("/categories?error=invalid");

  const context = await getActiveBusinessContext();
  const { data, error } = await context.supabase
    .from("product_categories")
    .update({ is_active: isActive })
    .eq("id", categoryId)
    .eq("organization_id", context.activeOrganization.id)
    .select("id")
    .maybeSingle();

  if (error?.code === "42501") redirect("/categories?error=forbidden");
  if (error || !data) redirect("/categories?error=save");

  revalidatePath("/categories");
  revalidatePath("/products");
  redirect("/categories?updated=1");
}

export async function createProduct(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const sku = String(formData.get("sku") ?? "").trim().toUpperCase();
  const barcode = String(formData.get("barcode") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const unitCode = String(formData.get("unitCode") ?? "unit").trim();
  const description = String(formData.get("description") ?? "").trim();
  const priceInput = String(formData.get("price") ?? "");
  const costInput = String(formData.get("cost") ?? "").trim();
  const trackInventory = String(formData.get("trackInventory") ?? "") === "on";

  if (
    name.length < 1 || name.length > 180 || description.length > 2000 ||
    sku.length > 64 || barcode.length > 64 ||
    (categoryId && !validId(categoryId)) ||
    !/^[a-zA-Z0-9_-]{1,24}$/.test(unitCode)
  ) {
    redirect("/products?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const currency = context.activeOrganization.base_currency as CurrencyCode;
  const priceMinor = parseMoneyToMinor(priceInput, currency);
  const costMinor = costInput ? parseMoneyToMinor(costInput, currency) : null;

  if (priceMinor === null || (costInput && costMinor === null)) {
    redirect("/products?error=invalid-price");
  }

  const { error } = await context.supabase.from("products").insert({
    organization_id: context.activeOrganization.id,
    category_id: categoryId || null,
    sku: sku || null,
    barcode: barcode || null,
    name,
    description: description || null,
    unit_code: unitCode,
    price_minor: priceMinor,
    cost_minor: costMinor,
    track_inventory: trackInventory,
    created_by: context.user.id,
  });

  if (error?.code === "23505") redirect("/products?error=duplicate");
  if (error?.code === "42501") redirect("/products?error=forbidden");
  if (error?.code === "23503") redirect("/products?error=invalid");
  if (error) redirect("/products?error=save");

  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/products?created=1");
}

export async function setProductActive(formData: FormData) {
  const productId = String(formData.get("productId") ?? "");
  const isActive = String(formData.get("isActive") ?? "") === "true";
  if (!validId(productId)) redirect("/products?error=invalid");

  const context = await getActiveBusinessContext();
  const { data, error } = await context.supabase
    .from("products")
    .update({ is_active: isActive })
    .eq("id", productId)
    .eq("organization_id", context.activeOrganization.id)
    .select("id")
    .maybeSingle();

  if (error?.code === "42501") redirect("/products?error=forbidden");
  if (error || !data) redirect("/products?error=save");

  revalidatePath("/products");
  revalidatePath("/dashboard");
  redirect("/products?updated=1");
}
