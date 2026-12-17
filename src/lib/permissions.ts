import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";

import { MODULES, moduleReadPermission } from "@/config/modules";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

/** Finance aliases and personal access rules for the organization owner. */
export function expandPermissionAliases(codes: Iterable<string>, isLinkedEmployee = false): Set<string> {
  const result = new Set(codes);
  if (result.has("finance.read") || result.has("finances.read")) {
    result.add("finance.read");
    result.add("finances.read");
  }
  result.add("settings.read");
  result.delete("career.manage");
  result.delete("career.employer.read");
  if (isLinkedEmployee) result.add("career.read");
  else result.delete("career.read");
  return result;
}

/** Personal areas cannot be disabled by an employer's configurable role. */
export function applyPersonalModulePermissions(codes: Iterable<string>, isLinkedEmployee: boolean): Set<string> {
  const result = new Set(codes);
  result.add("settings.read");
  if (isLinkedEmployee) result.add("career.read");
  else result.delete("career.read");
  result.delete("career.manage");
  result.delete("career.employer.read");
  return result;
}

/** Permissions are reused between the protected layout and page in one render. */
export const getUserPermissionCodes = cache(async function getUserPermissionCodes(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<Set<string>> {
  const { data: organization, error: organizationError } = await supabase
    .from("organizations").select("owner_user_id").eq("id", organizationId).maybeSingle();
  if (organizationError) throw new Error("Impossible de vérifier les autorisations de l'entreprise.");

  if (organization?.owner_user_id === userId) {
    const [{ data, error }, { data: linkedEmployee, error: linkedEmployeeError }] = await Promise.all([
      supabase.from("permissions").select("code"),
      supabase.from("employees").select("id").eq("organization_id", organizationId).eq("user_id", userId).limit(1).maybeSingle(),
    ]);
    if (error) throw new Error("Impossible de charger les autorisations.");
    if (linkedEmployeeError) throw new Error("Impossible de vérifier votre espace employé.");
    return expandPermissionAliases([...(data ?? []).map((permission) => permission.code), ...MODULES.map((module) => moduleReadPermission(module.slug)), "sales.create", "sales.update", "products.manage", "categories.manage", "stock.manage", "customers.manage", "suppliers.manage", "finance.manage", "hr.manage", "members.manage", "permissions.manage", "expenses.manage", "revenues.manage", "budgets.manage", "goals.manage", "promotions.manage", "feedback.manage", "finances.read"], Boolean(linkedEmployee));
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members").select("role_id")
    .eq("organization_id", organizationId).eq("user_id", userId).eq("status", "active").maybeSingle();
  if (membershipError) throw new Error("Impossible de vérifier votre rôle.");
  if (!membership) return new Set();

  const { data: linkedEmployee, error: linkedEmployeeError } = await supabase
    .from("employees").select("id").eq("organization_id", organizationId).eq("user_id", userId).limit(1).maybeSingle();
  if (linkedEmployeeError) throw new Error("Impossible de vérifier votre espace employé.");

  const { data: roleConfig, error: roleConfigError } = await supabase
    .from("organization_role_permission_configs").select("role_id")
    .eq("organization_id", organizationId).eq("role_id", membership.role_id).maybeSingle();
  if (roleConfigError) throw new Error("Impossible de vérifier la personnalisation des autorisations.");

  const rolePermissionsQuery = roleConfig
    ? supabase.from("organization_role_permissions").select("permission_id")
        .eq("organization_id", organizationId).eq("role_id", membership.role_id)
    : supabase.from("role_permissions").select("permission_id").eq("role_id", membership.role_id);
  const { data: rolePermissions, error: rolePermissionsError } = await rolePermissionsQuery;
  if (rolePermissionsError) throw new Error("Impossible de charger les autorisations de votre rôle.");

  const permissionIds = (rolePermissions ?? []).map((item) => item.permission_id);
  if (permissionIds.length === 0) return applyPersonalModulePermissions([], Boolean(linkedEmployee));

  const { data: permissions, error: permissionsError } = await supabase
    .from("permissions").select("code").in("id", permissionIds);
  if (permissionsError) throw new Error("Impossible de charger les autorisations.");
  const permissionCodes = expandPermissionAliases((permissions ?? []).map((permission) => permission.code));

  // The business owner alone gets the company dashboard. Invited members
  // work from their operational modules and cannot open the dashboard URL.
  permissionCodes.delete("dashboard.read");

  return applyPersonalModulePermissions(permissionCodes, Boolean(linkedEmployee));
});

/** Blocks a route before rendering if the member lacks module read access. */
export async function requireModuleReadPermission(moduleSlug: string): Promise<void> {
  const context = await getActiveBusinessContext();
  const permissionCodes = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissionCodes.has(moduleReadPermission(moduleSlug))) notFound();
}
