"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";

import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Save an organization-specific permission set for a non-owner role.
 * The database RPC repeats the owner check and performs the replacement atomically.
 */
export async function saveOrganizationRolePermissions(formData: FormData): Promise<void> {
  const roleId = String(formData.get("roleId") ?? "").trim();
  const permissionIds = formData.getAll("permissionIds").map((value) => String(value).trim());

  if (
    !UUID_PATTERN.test(roleId) ||
    permissionIds.length > 250 ||
    permissionIds.some((id) => !UUID_PATTERN.test(id)) ||
    new Set(permissionIds).size !== permissionIds.length
  ) {
    throw new Error("Les permissions transmises sont invalides.");
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);

  if (role !== "owner") {
    throw new Error("Seul le propriétaire peut modifier les permissions des rôles.");
  }

  const scopedSupabase = context.supabase as SupabaseClient;
  const { error } = await scopedSupabase.rpc("save_organization_role_permissions", {
    p_organization_id: organizationId,
    p_role_id: roleId,
    p_permission_ids: permissionIds,
  });

  if (error) {
    if (error.code === "42501") {
      throw new Error("Vous n'êtes pas autorisé à modifier ces permissions.");
    }
    throw new Error("Impossible d'enregistrer les permissions. Vérifiez que la migration est disponible.");
  }

  revalidatePath("/permissions");
  revalidatePath("/dashboard");
}
