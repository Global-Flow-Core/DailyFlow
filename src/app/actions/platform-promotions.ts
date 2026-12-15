"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

const allowedPlans = new Set(["free", "standard", "premium", "ultimate", "enterprise"]);

function value(formData: FormData, key: string, maxLength: number): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw.trim().slice(0, maxLength) : "";
}

function parseDate(raw: string, endOfDay = false): string | null | undefined {
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const date = new Date(`${raw}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return undefined;
  return date.toISOString();
}

async function requirePlatformBillingAdmin() {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: level, error } = await supabase.rpc("current_platform_admin_level");
  if (error || !["super_admin", "billing_admin"].includes(level ?? "")) {
    redirect("/admin/promotions?error=forbidden");
  }
  return supabase;
}

export async function createPlatformSubscriptionPromotion(formData: FormData) {
  const supabase = await requirePlatformBillingAdmin();
  const name = value(formData, "name", 160);
  const description = value(formData, "description", 1000);
  const code = value(formData, "code", 64).toUpperCase();
  const discountType = value(formData, "discountType", 20);
  const discountValue = Number(value(formData, "discountValue", 32));
  const startsOn = value(formData, "startsOn", 10);
  const endsOn = value(formData, "endsOn", 10);
  const maxRaw = value(formData, "maxRedemptions", 12);
  const maxPerOrgRaw = value(formData, "maxRedemptionsPerOrg", 12);
  const maxRedemptions = maxRaw ? Number(maxRaw) : null;
  const maxPerOrg = maxPerOrgRaw ? Number(maxPerOrgRaw) : null;
  const eligiblePlans = [...new Set(formData.getAll("eligiblePlans").map((item) => String(item)))];
  const startsAt = parseDate(startsOn);
  const endsAt = parseDate(endsOn, true);

  if (
    name.length < 2 ||
    !/^[A-Z0-9][A-Z0-9_-]{2,63}$/.test(code) ||
    !["percentage", "fixed_amount"].includes(discountType) ||
    !Number.isFinite(discountValue) ||
    discountValue <= 0 ||
    (discountType === "percentage" && discountValue > 100) ||
    (discountType === "fixed_amount" && !Number.isSafeInteger(discountValue)) ||
    eligiblePlans.length < 1 ||
    eligiblePlans.some((plan) => !allowedPlans.has(plan)) ||
    (maxRedemptions !== null && (!Number.isSafeInteger(maxRedemptions) || maxRedemptions <= 0)) ||
    (maxPerOrg !== null && (!Number.isSafeInteger(maxPerOrg) || maxPerOrg <= 0)) ||
    startsAt === undefined ||
    endsAt === undefined ||
    (startsOn && endsOn && endsOn < startsOn)
  ) {
    redirect("/admin/promotions?error=invalid");
  }

  const { error } = await supabase.rpc("create_platform_subscription_promotion", {
    p_name: name,
    p_description: description || null,
    p_code: code,
    p_discount_type: discountType,
    p_discount_value: discountValue,
    p_eligible_plan_codes: eligiblePlans,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_max_redemptions: maxRedemptions,
    p_max_redemptions_per_org: maxPerOrg,
  });

  if (error) {
    if (error.code === "42501") redirect("/admin/promotions?error=forbidden");
    if (error.code === "23505") redirect("/admin/promotions?error=duplicate-code");
    if (error.code === "22023") redirect("/admin/promotions?error=invalid");
    redirect("/admin/promotions?error=save");
  }

  revalidatePath("/admin/promotions");
  redirect("/admin/promotions?success=created");
}
