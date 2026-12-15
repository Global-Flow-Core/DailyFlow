"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserPermissionCodes } from "@/lib/permissions";
import { currencyExponent, type CurrencyCode } from "@/lib/money";

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseMinorAmount(
  raw: string,
  currency: CurrencyCode,
  optional = false,
): number | null {
  if (optional && raw === "") {
    return null;
  }
  if (raw === "") {
    return null;
  }

  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) {
    return null;
  }

  const minor = Math.round(amount * 10 ** currencyExponent(currency));
  return Number.isSafeInteger(minor) ? minor : null;
}

export async function createCategory(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("categories.manage")) redirect("/categories?error=forbidden");
  const name = readText(formData, "name");
  const description = readText(formData, "description");
  const parentId = readText(formData, "parent_id");

  if (name.length < 2 || name.length > 120) {
    redirect("/categories?error=invalid");
  }

  const { error } = await context.supabase.from("product_categories").insert({
    organization_id: context.activeOrganization.id,
    name,
    description: description || null,
    parent_id: parentId || null,
    created_by: context.user.id,
  });

  if (error) {
    if (error.code === "23505") redirect("/categories?error=duplicate");
    if (error.code === "42501") redirect("/categories?error=forbidden");
    redirect("/categories?error=save");
  }

  revalidatePath("/categories");
  revalidatePath("/products");
  redirect("/categories?success=created");
}

export async function createProduct(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("products.manage")) redirect("/products?error=forbidden");

  const name = readText(formData, "name");
  const sku = readText(formData, "sku");
  const barcode = readText(formData, "barcode");
  const description = readText(formData, "description");
  const categoryId = readText(formData, "category_id");
  const unitCode = readText(formData, "unit_code") || "unit";
  const priceRaw = readText(formData, "price");
  const costRaw = readText(formData, "cost");
  const currency = context.activeOrganization.base_currency as CurrencyCode;

  if (name.length < 2 || name.length > 180 || unitCode.length > 24) {
    redirect("/products?error=invalid");
  }

  const priceMinor = parseMinorAmount(priceRaw, currency);
  const costMinor = parseMinorAmount(costRaw, currency, true);
  if (priceMinor === null || (costRaw !== "" && costMinor === null)) {
    redirect("/products?error=invalid-price");
  }

  const { error } = await context.supabase.rpc("create_product", {
    p_organization_id: context.activeOrganization.id,
    p_category_id: categoryId || null,
    p_name: name,
    p_sku: sku || null,
    p_barcode: barcode || null,
    p_description: description || null,
    p_unit_code: unitCode,
    p_price_minor: priceMinor,
    p_cost_minor: permissions.has("finances.read") ? costMinor : null,
    p_track_inventory: formData.get("track_inventory") === "on",
  });

  if (error) {
    if (error.code === "23505") redirect("/products?error=duplicate");
    if (error.code === "42501") redirect("/products?error=forbidden");
    if (error.code === "22023") redirect("/products?error=invalid");
    redirect("/products?error=save");
  }

  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/dashboard");
  redirect("/products?success=created");
}


export async function updateProduct(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("products.manage")) redirect("/products?error=forbidden");

  const productId = readText(formData, "product_id");
  const name = readText(formData, "name");
  const sku = readText(formData, "sku");
  const barcode = readText(formData, "barcode");
  const description = readText(formData, "description");
  const categoryId = readText(formData, "category_id");
  const unitCode = readText(formData, "unit_code") || "unit";
  const priceRaw = readText(formData, "price");
  const lowStockRaw = readText(formData, "low_stock_threshold");
  const lowStockInput = lowStockRaw === "" ? 0 : Number(lowStockRaw);
  const lowStockThreshold = Math.round(lowStockInput * 1000) / 1000;
  const priceMinor = parseMinorAmount(priceRaw, context.activeOrganization.base_currency as CurrencyCode);

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)
      || name.length < 2 || name.length > 180 || unitCode.length > 24
      || sku.length > 64 || barcode.length > 64 || description.length > 1000
      || priceMinor === null || !Number.isFinite(lowStockInput) || lowStockInput < 0
      || lowStockInput > 99999999 || Math.abs(lowStockInput - lowStockThreshold) > 0.000001) {
    redirect("/products?error=invalid");
  }

  const { error } = await context.supabase.from("products").update({
    name,
    sku: sku || null,
    barcode: barcode || null,
    description: description || null,
    category_id: categoryId || null,
    unit_code: unitCode,
    price_minor: priceMinor,
    low_stock_threshold: lowStockThreshold,
    track_inventory: formData.get("track_inventory") === "on",
    is_active: formData.get("is_active") === "on",
  }).eq("id", productId).eq("organization_id", context.activeOrganization.id);

  if (error) {
    if (error.code === "23505") redirect("/products?error=duplicate");
    if (error.code === "42501") redirect("/products?error=forbidden");
    redirect("/products?error=save");
  }

  revalidatePath("/products");
  revalidatePath("/stock");
  revalidatePath("/sales");
  revalidatePath("/dashboard");
  redirect("/products?success=updated");
}

export async function updateCategory(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("categories.manage")) redirect("/categories?error=forbidden");

  const categoryId = readText(formData, "category_id");
  const name = readText(formData, "name");
  const description = readText(formData, "description");
  const parentId = readText(formData, "parent_id");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryId)
      || name.length < 2 || name.length > 120 || description.length > 500
      || parentId === categoryId) {
    redirect("/categories?error=invalid");
  }

  if (parentId) {
    const { data: parent, error: parentError } = await context.supabase
      .from("product_categories")
      .select("id, parent_id")
      .eq("id", parentId)
      .eq("organization_id", context.activeOrganization.id)
      .eq("is_active", true)
      .maybeSingle();
    if (parentError || !parent || parent.parent_id) redirect("/categories?error=invalid");
  }

  const { error } = await context.supabase.from("product_categories").update({
    name,
    description: description || null,
    parent_id: parentId || null,
    is_active: formData.get("is_active") === "on",
  }).eq("id", categoryId).eq("organization_id", context.activeOrganization.id);

  if (error) {
    if (error.code === "23505") redirect("/categories?error=duplicate");
    if (error.code === "42501") redirect("/categories?error=forbidden");
    redirect("/categories?error=save");
  }

  revalidatePath("/categories");
  revalidatePath("/products");
  redirect("/categories?success=updated");
}
