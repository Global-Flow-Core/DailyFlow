"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserOrganizationRole } from "@/lib/organizations";

const CURRENCIES = new Set(["XOF", "XAF", "NGN", "GHS", "KES", "USD", "EUR"]);

function value(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? "").trim().slice(0, max);
}

export async function updateOrganizationSettings(formData: FormData) {
  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );

  if (role !== "owner" && role !== "admin") {
    redirect("/settings?error=forbidden");
  }

  const name = value(formData, "name", 160);
  const legalName = value(formData, "legalName", 180);
  const countryCode = value(formData, "countryCode", 2).toUpperCase();
  const baseCurrency = value(formData, "baseCurrency", 3).toUpperCase();
  const timezone = value(formData, "timezone", 80);

  if (
    name.length < 2 ||
    !/^[A-Z]{2}$/.test(countryCode) ||
    !CURRENCIES.has(baseCurrency) ||
    timezone.length < 3
  ) {
    redirect("/settings?error=invalid");
  }

  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone: timezone });
  } catch {
    redirect("/settings?error=timezone");
  }

  const { data, error } = await context.supabase
    .from("organizations")
    .update({
      name,
      legal_name: legalName || null,
      country_code: countryCode,
      base_currency: baseCurrency,
      timezone,
    })
    .eq("id", context.activeOrganization.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirect("/settings?error=save");
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  redirect("/settings?updated=1");
}
