import { connection } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getUserLocations, getUserOrganizations } from "@/lib/organizations";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function getActiveBusinessContext() {
  // La session Supabase dépend de la requête réelle et ne doit jamais être pré-rendue.
  await connection();

  if (!isSupabaseConfigured()) {
    redirect("/login?setup=required");
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const organizations = await getUserOrganizations(supabase, user.id);
  if (organizations.length === 0) {
    redirect("/onboarding");
  }

  const cookieStore = await cookies();
  const requestedOrganizationId = cookieStore.get(
    "dailyflow_active_organization",
  )?.value;
  const activeOrganization =
    organizations.find((organization) => organization.id === requestedOrganizationId) ??
    organizations[0];

  const locations = await getUserLocations(supabase, activeOrganization.id);
  const requestedLocationId = cookieStore.get("dailyflow_active_location")?.value;
  const activeLocation =
    locations.find((location) => location.id === requestedLocationId) ??
    locations[0] ??
    null;

  return {
    supabase,
    user,
    organizations,
    activeOrganization,
    locations,
    activeLocation,
  };
}
