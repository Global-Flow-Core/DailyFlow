import { notFound, redirect } from "next/navigation";

import { MODULES, moduleReadPermission } from "@/config/modules";
import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

/**
 * Single authenticated entry point. Employees without dashboard access land
 * directly in Sales; other members are sent to their first permitted module.
 */
export default async function WorkspaceEntryPage() {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );

  if (permissions.has(moduleReadPermission("dashboard"))) {
    redirect("/dashboard");
  }

  if (permissions.has(moduleReadPermission("sales"))) {
    redirect("/sales");
  }

  const firstAllowedModule = MODULES.find(
    (module) => module.slug !== "dashboard" &&
      permissions.has(moduleReadPermission(module.slug)),
  );

  if (firstAllowedModule) {
    redirect(`/${firstAllowedModule.slug}`);
  }

  notFound();
}
