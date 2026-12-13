"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { currencyExponent, type CurrencyCode } from "@/lib/money";
import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

function textValue(formData: FormData, key: string, max: number): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function createOrganizationPromotion(formData: FormData) {
  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const permissions = await getUserPermissionCodes(
    context.supabase,
    organizationId,
    context.user.id,
  );

  if (!permissions.has("promotions.manage")) {
    redirect("/settings/promotions?error=forbidden");
  }

  const name = textValue(formData, "name", 160);
  const description = textValue(formData, "description", 1000);
  const code = textValue(formData, "code", 64).toUpperCase();
  const discountType = textValue(formData, "discountType", 20);
  const rawDiscount = textValue(formData, "discountValue", 30);
  const startsOn = textValue(formData, "startsOn", 10);
  const endsOn = textValue(formData, "endsOn", 10);
  const rawMaxRedemptions = textValue(formData, "maxRedemptions", 12);
  const rawMinimumOrder = textValue(formData, "minimumOrder", 30);
  const scope = textValue(formData, "scope", 20);
  const locationIds = formData.getAll("locationIds").map((value) => String(value));
  const discountValue = Number(rawDiscount);
  const maxRedemptions = rawMaxRedemptions ? Number(rawMaxRedemptions) : null;
  const minimumOrder = rawMinimumOrder ? Number(rawMinimumOrder) : null;
  const exponent = currencyExponent(context.activeOrganization.base_currency as CurrencyCode);
  const minimumOrderMinor = minimumOrder === null ? null : Math.round(minimumOrder * 10 ** exponent);

  if (
    name.length < 2 ||
    !["percentage", "fixed_amount"].includes(discountType) ||
    !Number.isFinite(discountValue) ||
    discountValue <= 0 ||
    (discountType === "percentage" && discountValue > 100) ||
    (maxRedemptions !== null && (!Number.isSafeInteger(maxRedemptions) || maxRedemptions <= 0 || maxRedemptions > 2147483647)) ||
    (minimumOrder !== null && (!Number.isFinite(minimumOrder) || minimumOrder < 0 || !Number.isSafeInteger(minimumOrderMinor))) ||
    !["all", "selected"].includes(scope) ||
    (scope === "selected" && (locationIds.length < 1 || locationIds.length > 20)) ||
    new Set(locationIds).size !== locationIds.length
  ) {
    redirect("/settings/promotions?error=invalid");
  }

  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (
    (startsOn && !datePattern.test(startsOn)) ||
    (endsOn && !datePattern.test(endsOn)) ||
    (startsOn && endsOn && endsOn < startsOn)
  ) {
    redirect("/settings/promotions?error=invalid");
  }

  const parseDate = (value: string, endOfDay = false): string | null => {
    if (!value) return null;
    const parsed = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
      return null;
    }
    return parsed.toISOString();
  };
  const startsAt = parseDate(startsOn);
  const endsAt = parseDate(endsOn, true);
  if ((startsOn && !startsAt) || (endsOn && !endsAt)) {
    redirect("/settings/promotions?error=invalid");
  }

  const { error } = await context.supabase.rpc("create_organization_promotion", {
    p_organization_id: organizationId,
    p_name: name,
    p_description: description || null,
    p_code: code || null,
    p_discount_type: discountType,
    p_discount_value: discountValue,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_minimum_order_minor: minimumOrderMinor,
    p_max_redemptions: maxRedemptions,
    p_location_ids: scope === "selected" ? locationIds : null,
  });

  if (error) {
    if (error.code === "42501") redirect("/settings/promotions?error=forbidden");
    if (error.code === "23505") redirect("/settings/promotions?error=duplicate-code");
    if (error.code === "22023") redirect("/settings/promotions?error=invalid");
    redirect("/settings/promotions?error=save");
  }

  revalidatePath("/settings/promotions");
  revalidatePath("/settings");
  redirect("/settings/promotions?success=created");
}
