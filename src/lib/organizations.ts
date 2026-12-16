import type { SupabaseClient } from "@supabase/supabase-js";

export type OrganizationSummary = {
  id: string;
  name: string;
  slug: string;
  country_code: string;
  base_currency: string;
  timezone: string;
};

export type LocationSummary = {
  id: string;
  name: string;
  code: string;
  is_primary: boolean;
  timezone?: string;
};

export async function getUserOrganizations(
  supabase: SupabaseClient,
  userId: string,
): Promise<OrganizationSummary[]> {
  const [membershipResult, ownershipResult] = await Promise.all([
    supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", userId)
      .eq("status", "active"),
    supabase
      .from("organizations")
      .select("id")
      .eq("owner_user_id", userId)
      .eq("status", "active"),
  ]);

  if (membershipResult.error || ownershipResult.error) {
    throw new Error("Impossible de charger vos entreprises.");
  }

  const organizationIds = Array.from(
    new Set([
      ...(membershipResult.data ?? []).map((membership) => membership.organization_id),
      ...(ownershipResult.data ?? []).map((organization) => organization.id),
    ]),
  );

  if (organizationIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("organizations")
    .select("id, name, slug, country_code, base_currency, timezone")
    .in("id", organizationIds)
    .eq("status", "active")
    .order("name");

  if (error) {
    throw new Error("Impossible de charger vos entreprises.");
  }

  return data ?? [];
}

export async function getUserLocations(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<LocationSummary[]> {
  const { data, error } = await supabase
    .from("locations")
    .select("id, name, code, is_primary, timezone")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("is_primary", { ascending: false })
    .order("name");

  if (error) {
    throw new Error("Impossible de charger les établissements accessibles.");
  }

  return data ?? [];
}

export async function getUserOrganizationRole(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<string | null> {
  const { data: ownedOrganization, error: ownerError } = await supabase
    .from("organizations")
    .select("id")
    .eq("id", organizationId)
    .eq("owner_user_id", userId)
    .maybeSingle();

  if (ownerError) {
    throw new Error("Impossible de vérifier vos droits.");
  }
  if (ownedOrganization) {
    return "owner";
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("role_id")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError || !membership) {
    return null;
  }

  const { data: role, error: roleError } = await supabase
    .from("roles")
    .select("code")
    .eq("id", membership.role_id)
    .maybeSingle();

  if (roleError) {
    throw new Error("Impossible de vérifier votre rôle.");
  }

  return role?.code ?? null;
}
