"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { MODULES, moduleReadPermission } from "@/config/modules";
import type { InterfacePreferences } from "@/lib/interface-preferences";

const allowed = {
  color_mode: ["light", "dark", "system"],
  accent_color: ["violet", "blue", "emerald", "amber", "rose", "cyan", "sunset", "graphite"],
  interface_style: ["classic", "soft", "minimal"],
  density: ["comfortable", "compact"],
  sidebar_style: ["midnight", "light", "accent"],
} as const;

function readChoice<K extends keyof typeof allowed>(formData: FormData, key: K): (typeof allowed)[K][number] | null {
  const value = String(formData.get(key) ?? "");
  return allowed[key].includes(value as never) ? value as (typeof allowed)[K][number] : null;
}

export async function saveInterfacePreferences(formData: FormData) {
  const context = await getActiveBusinessContext();
  const preferences = {
    color_mode: readChoice(formData, "color_mode"),
    accent_color: readChoice(formData, "accent_color"),
    interface_style: readChoice(formData, "interface_style"),
    density: readChoice(formData, "density"),
    sidebar_style: readChoice(formData, "sidebar_style"),
  };

  if (Object.values(preferences).some((value) => value === null)) {
    redirect("/preferences?error=invalid");
  }

  const safePreferences = preferences as InterfacePreferences;
  const { error } = await context.supabase
    .from("user_interface_preferences")
    .upsert({ user_id: context.user.id, ...safePreferences, updated_at: new Date().toISOString() }, { onConflict: "user_id" });

  if (error) {
    redirect("/preferences?error=save");
  }

  revalidatePath("/preferences");
  revalidatePath("/", "layout");
  redirect("/preferences?saved=1");
}


export async function saveDashboardPreferences(formData: FormData) {
  await requireModuleReadPermission("dashboard");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canSeeFinancialDashboard = permissions.has("finances.read") && permissions.has("sales.read");
  const allowed = canSeeFinancialDashboard ? ["context", "kpis", "analytics", "finance_details", "shortcuts"] : ["context", "operations", "shortcuts"];
  const requestedOrder = String(formData.get("dashboard_widget_order") ?? "").split(",").filter(Boolean);
  const requestedVisible = String(formData.get("dashboard_visible_widgets") ?? "").split(",").filter(Boolean);
  const requestedShortcuts = String(formData.get("dashboard_shortcuts") ?? "").split(",").filter(Boolean);
  const allowedShortcuts = MODULES.filter((module) => module.slug !== "dashboard" && permissions.has(moduleReadPermission(module.slug)));
  const dashboardShortcuts = allowedShortcuts.filter((module) => requestedShortcuts.includes(module.slug)).map((module) => module.slug);
  const order = [...new Set(requestedOrder.filter((id) => allowed.includes(id)))];
  for (const id of allowed) if (!order.includes(id)) order.push(id);
  const visible = new Set(requestedVisible.filter((id) => allowed.includes(id)));
  const hidden = allowed.filter((id) => !visible.has(id));
  const { error } = await context.supabase.from("user_interface_preferences").upsert({ user_id: context.user.id, dashboard_widget_order: order, dashboard_hidden_widgets: hidden, dashboard_shortcuts: dashboardShortcuts, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) redirect("/preferences/dashboard?error=save");
  revalidatePath("/dashboard");
  revalidatePath("/preferences/dashboard");
  redirect("/preferences/dashboard?saved=1");
}
