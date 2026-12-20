import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";

import { MODULES, moduleReadPermission } from "@/config/modules";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

/** Finance aliases and personal access rules for the organization owner. */
export function expandPermissionAliases(codes: Iterable<string>): Set<string> {
  const result = new Set(codes);
  if (result.has("finance.read") || result.has("finances.read")) {
    result.add("finance.read");
    result.add("finances.read");
  }
  result.add("settings.read");
  return result;
}

/** Personal areas cannot be disabled by an employer's configurable role. */
export function applyPersonalModulePermissions(codes: Iterable<string>, isLinkedEmployee = false): Set<string> {
  const result = new Set(codes);
  result.add("settings.read");
  if (isLinkedEmployee) {
    result.delete("career.manage");
    result.delete("career.employer.read");
    result.add("career.read");
  } else {
    // Career is a personal employee area, never an employer navigation module.
    result.delete("career.read");
  }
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
    const { data, error } = await supabase.from("permissions").select("code");
    if (error) throw new Error("Impossible de charger les autorisations.");
    return applyPersonalModulePermissions(expandPermissionAliases([...(data ?? []).map((permission) => permission.code), ...MODULES.map((module) => moduleReadPermission(module.slug)), "sales.create", "sales.update", "products.manage", "categories.manage", "stock.manage", "customers.manage", "suppliers.manage", "finance.manage", "hr.manage", "members.manage", "permissions.manage", "expenses.manage", "revenues.manage", "budgets.manage", "goals.manage", "promotions.manage", "feedback.manage", "finances.read"]));
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members").select("id,role_id,custom_role_id")
    .eq("organization_id", organizationId).eq("user_id", userId).eq("status", "active").maybeSingle();
  if (membershipError) throw new Error("Impossible de vérifier votre rôle.");
  if (!membership) return new Set();

  const { data: role, error: roleError } = await supabase
    .from("roles").select("code").eq("id", membership.role_id).maybeSingle();
  if (roleError) throw new Error("Impossible de vérifier votre type de compte.");

  const { data: linkedEmployee, error: linkedEmployeeError } = await supabase
    .from("employees").select("id").eq("organization_id", organizationId).eq("user_id", userId).limit(1).maybeSingle();
  if (linkedEmployeeError) throw new Error("Impossible de vérifier votre espace employé.");

  const permissionIds = await (async (): Promise<string[]> => {
    if (membership.custom_role_id) {
      const { data: customRole, error: customRoleError } = await supabase
        .from("organization_custom_roles").select("id,is_active")
        .eq("organization_id", organizationId).eq("id", membership.custom_role_id).maybeSingle();
      if (customRoleError) throw new Error("Impossible de vérifier votre grade.");
      if (!customRole?.is_active) return [];
      const { data, error } = await supabase.from("organization_custom_role_permissions").select("permission_id")
        .eq("organization_id", organizationId).eq("custom_role_id", membership.custom_role_id);
      if (error) throw new Error("Impossible de charger les autorisations de votre grade.");
      return (data ?? []).map((item) => item.permission_id);
    }

    const { data: roleConfig, error: roleConfigError } = await supabase
      .from("organization_role_permission_configs").select("role_id")
      .eq("organization_id", organizationId).eq("role_id", membership.role_id).maybeSingle();
    if (roleConfigError) throw new Error("Impossible de vérifier la personnalisation des autorisations.");
    const { data, error } = roleConfig
      ? await supabase.from("organization_role_permissions").select("permission_id")
          .eq("organization_id", organizationId).eq("role_id", membership.role_id)
      : await supabase.from("role_permissions").select("permission_id").eq("role_id", membership.role_id);
    if (error) throw new Error("Impossible de charger les autorisations de votre rôle.");
    return (data ?? []).map((item) => item.permission_id);
  })();
  const isEmployeeAccount = role?.code === "employee" && Boolean(linkedEmployee);
  const { data: permissions, error: permissionsError } = permissionIds.length
    ? await supabase.from("permissions").select("code").in("id", permissionIds)
    : { data: [], error: null };
  if (permissionsError) throw new Error("Impossible de charger les autorisations.");
  const permissionCodes = expandPermissionAliases((permissions ?? []).map((permission) => permission.code));

  // Explicit per-member grants/denials take precedence over the role baseline.
  const { data: memberOverrides, error: memberOverridesError } = await supabase
    .from("organization_member_permission_overrides")
    .select("permission_id,effect")
    .eq("organization_id", organizationId)
    .eq("member_id", membership.id);
  if (memberOverridesError) throw new Error("Impossible de charger vos autorisations individuelles.");
  const overrideIds = (memberOverrides ?? []).map((item) => item.permission_id);
  const { data: overridePermissions, error: overridePermissionsError } = overrideIds.length
    ? await supabase.from("permissions").select("id,code").in("id", overrideIds)
    : { data: [], error: null };
  if (overridePermissionsError) throw new Error("Impossible de charger vos autorisations individuelles.");
  const overrideCodes = new Map((overridePermissions ?? []).map((item) => [item.id, item.code]));
  // Denials always win when conflicting overrides exist, including finance aliases.
  const overrideEffects = new Map<string, { grant: boolean; deny: boolean }>();
  for (const override of memberOverrides ?? []) {
    const code = overrideCodes.get(override.permission_id);
    if (!code) continue;
    const current = overrideEffects.get(code) ?? { grant: false, deny: false };
    if (override.effect === "grant") current.grant = true;
    if (override.effect === "deny") current.deny = true;
    overrideEffects.set(code, current);
  }
  for (const [code, effect] of overrideEffects) {
    if (effect.deny) {
      permissionCodes.delete(code);
      if (code === "finance.read" || code === "finances.read") {
        permissionCodes.delete("finance.read");
        permissionCodes.delete("finances.read");
      }
    } else if (effect.grant) {
      permissionCodes.add(code);
      if (code === "finance.read" || code === "finances.read") {
        permissionCodes.add("finance.read");
        permissionCodes.add("finances.read");
      }
    }
  }


  // The business owner alone gets the company dashboard. Invited members
  // work from their operational modules and cannot open the dashboard URL.
  permissionCodes.delete("dashboard.read");
  // Subscription management remains exclusive to the organization owner.
  permissionCodes.delete("subscription.read");
  permissionCodes.delete("subscription.manage");

  return applyPersonalModulePermissions(permissionCodes, isEmployeeAccount);
});

/** Blocks a route before rendering if the member lacks module read access. */
export async function requireModuleReadPermission(moduleSlug: string): Promise<void> {
  const context = await getActiveBusinessContext();
  const permissionCodes = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissionCodes.has(moduleReadPermission(moduleSlug))) notFound();
}
