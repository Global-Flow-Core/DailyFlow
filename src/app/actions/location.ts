"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserLocations, getUserOrganizationRole, getUserOrganizations } from "@/lib/organizations";
import { createClient } from "@/lib/supabase/server";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

export async function selectActiveLocation(formData: FormData) {
  const locationId = String(formData.get("locationId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(locationId)) {
    redirect("/dashboard?location=invalid");
  }

  const cookieStore = await cookies();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const organizations = await getUserOrganizations(supabase, user.id);
  const requestedOrganizationId = cookieStore.get("dailyflow_active_organization")?.value;
  const activeOrganization = organizations.find(
    (organization) => organization.id === requestedOrganizationId,
  ) ?? organizations[0];

  if (!activeOrganization) {
    redirect("/onboarding");
  }

  // La liste est filtrée par RLS : seuls les établissements accessibles au membre sont proposés.
  const accessibleLocations = await getUserLocations(supabase, activeOrganization.id);
  if (!accessibleLocations.some((location) => location.id === locationId)) {
    redirect("/dashboard?location=forbidden");
  }
  const organizationId = activeOrganization.id;

  cookieStore.set("dailyflow_active_organization", organizationId, cookieOptions);
  cookieStore.set("dailyflow_active_location", locationId, cookieOptions);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function createLocation(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const addressLine = String(formData.get("addressLine") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();

  if (name.length < 2 || name.length > 160 || !/^[A-Z0-9_-]{2,32}$/.test(code)) {
    redirect("/locations?error=invalid");
  }

  const cookieStore = await cookies();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let organizationId = cookieStore.get("dailyflow_active_organization")?.value;
  if (!organizationId) {
    const organizations = await getUserOrganizations(supabase, user.id);
    organizationId = organizations[0]?.id;
  }
  if (!organizationId) {
    redirect("/onboarding");
  }

  const role = await getUserOrganizationRole(supabase, organizationId, user.id);
  if (role !== "owner" && role !== "admin") {
    redirect("/locations?error=forbidden");
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("country_code, timezone")
    .eq("id", organizationId)
    .eq("status", "active")
    .maybeSingle();

  if (organizationError || !organization) {
    redirect("/dashboard?organization=unavailable");
  }

  const { error } = await supabase.from("locations").insert({
    organization_id: organizationId,
    name,
    code,
    address_line: addressLine || null,
    city: city || null,
    country_code: organization.country_code,
    timezone: organization.timezone,
    is_primary: false,
    is_active: true,
  });

  if (error?.code === "23505") {
    redirect("/locations?error=duplicate-code");
  }
  if (error?.code === "42501") {
    redirect("/locations?error=forbidden");
  }
  if (error) {
    redirect("/locations?error=save");
  }

  revalidatePath("/locations");
  revalidatePath("/dashboard");
  redirect("/locations?created=1");
}

export async function updateLocation(formData: FormData) {
  const locationId = String(formData.get("locationId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const addressLine = String(formData.get("addressLine") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();

  if (
    !/^[0-9a-f-]{36}$/i.test(locationId) ||
    name.length < 2 ||
    name.length > 160 ||
    !/^[A-Z0-9_-]{2,32}$/.test(code) ||
    addressLine.length > 240 ||
    city.length > 120
  ) {
    redirect("/locations?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );

  if (role !== "owner" && role !== "admin") {
    redirect("/locations?error=forbidden");
  }

  const { data, error } = await context.supabase
    .from("locations")
    .update({
      name,
      code,
      address_line: addressLine || null,
      city: city || null,
    })
    .eq("id", locationId)
    .eq("organization_id", context.activeOrganization.id)
    .select("id")
    .maybeSingle();

  if (error?.code === "23505") {
    redirect("/locations?error=duplicate-code");
  }
  if (error?.code === "42501" || (!error && !data)) {
    redirect("/locations?error=forbidden");
  }
  if (error) {
    redirect("/locations?error=save");
  }

  revalidatePath("/locations");
  revalidatePath("/dashboard");
  redirect("/locations?updated=1");
}
