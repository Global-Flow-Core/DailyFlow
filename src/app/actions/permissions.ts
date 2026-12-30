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


/** Save explicit grants/denials for one active member. */
export async function saveOrganizationMemberPermissionOverrides(formData: FormData): Promise<void> {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const grantPermissionIds = formData.getAll("grantPermissionIds").map((value) => String(value).trim());
  const denyPermissionIds = formData.getAll("denyPermissionIds").map((value) => String(value).trim());

  if (
    !UUID_PATTERN.test(memberId) ||
    grantPermissionIds.length > 250 ||
    denyPermissionIds.length > 250 ||
    [...grantPermissionIds, ...denyPermissionIds].some((id) => !UUID_PATTERN.test(id)) ||
    new Set(grantPermissionIds).size !== grantPermissionIds.length ||
    new Set(denyPermissionIds).size !== denyPermissionIds.length ||
    grantPermissionIds.some((id) => denyPermissionIds.includes(id))
  ) {
    throw new Error("Les autorisations individuelles transmises sont invalides.");
  }

  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (role !== "owner") {
    throw new Error("Seul le propriétaire peut modifier les autorisations individuelles.");
  }

  const { error } = await context.supabase.rpc("save_organization_member_permission_overrides", {
    p_organization_id: context.activeOrganization.id,
    p_member_id: memberId,
    p_grant_permission_ids: grantPermissionIds,
    p_deny_permission_ids: denyPermissionIds,
  });
  if (error) {
    if (error.code === "42501") {
      throw new Error("Vous n'êtes pas autorisé à modifier ces autorisations.");
    }
    throw new Error("Impossible d'enregistrer les autorisations individuelles.");
  }

  revalidatePath("/permissions");
  revalidatePath("/dashboard");
}
