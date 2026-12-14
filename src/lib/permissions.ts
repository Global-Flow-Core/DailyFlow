import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";

import { MODULES, moduleReadPermission } from "@/config/modules";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

/**
 * Lit les permissions effectives depuis le catalogue de rôles.
 * Les actions serveur restent protégées par la RLS : ce helper sert à adapter l'interface.
 */
export async function getUserPermissionCodes(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<Set<string>> {
  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("owner_user_id")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError) {
    throw new Error("Impossible de vérifier les autorisations de l'entreprise.");
  }

  if (organization?.owner_user_id === userId) {
    const { data, error } = await supabase.from("permissions").select("code");
    if (error) {
      throw new Error("Impossible de charger les autorisations.");
    }
    return new Set([...(data ?? []).map((permission) => permission.code), ...MODULES.map((module) => moduleReadPermission(module.slug)), "sales.create", "sales.update", "products.manage", "categories.manage", "stock.manage", "customers.manage", "suppliers.manage", "finance.manage", "hr.manage", "members.manage", "permissions.manage", "expenses.manage", "revenues.manage", "budgets.manage", "promotions.manage", "feedback.manage", "finances.read"]);
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("role_id")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError) {
    throw new Error("Impossible de vérifier votre rôle.");
  }
  if (!membership) {
    return new Set();
  }

  // A customized role uses its organization's explicit grants. Untouched roles
  // continue to inherit the shared system defaults from role_permissions.
  const scopedSupabase = supabase as SupabaseClient;
  const { data: roleConfig, error: roleConfigError } = await scopedSupabase
    .from("organization_role_permission_configs")
    .select("role_id")
    .eq("organization_id", organizationId)
    .eq("role_id", membership.role_id)
    .maybeSingle();

  if (roleConfigError) {
    throw new Error("Impossible de vérifier la personnalisation des autorisations.");
  }

  const rolePermissionsQuery = roleConfig
    ? scopedSupabase
        .from("organization_role_permissions")
        .select("permission_id")
        .eq("organization_id", organizationId)
        .eq("role_id", membership.role_id)
    : scopedSupabase
        .from("role_permissions")
        .select("permission_id")
        .eq("role_id", membership.role_id);

  const { data: rolePermissions, error: rolePermissionsError } = await rolePermissionsQuery;
  if (rolePermissionsError) {
    throw new Error("Impossible de charger les autorisations de votre rôle.");
  }

  const permissionIds = (rolePermissions ?? []).map((item) => item.permission_id);
  if (permissionIds.length === 0) {
    return new Set();
  }

  const { data: permissions, error: permissionsError } = await supabase
    .from("permissions")
    .select("code")
    .in("id", permissionIds);

  if (permissionsError) {
    throw new Error("Impossible de charger les autorisations.");
  }

  return new Set((permissions ?? []).map((permission) => permission.code));
}


/** Bloque une route avant son rendu si le membre ne possède pas le droit de lecture du module. */
export async function requireModuleReadPermission(moduleSlug: string): Promise<void> {
  const context = await getActiveBusinessContext();
  const permissionCodes = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissionCodes.has(moduleReadPermission(moduleSlug))) {
    notFound();
  }
}
