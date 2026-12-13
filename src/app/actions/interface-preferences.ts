"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import type { InterfacePreferences } from "@/lib/interface-preferences";

const allowed = {
  color_mode: ["light", "dark", "system"],
  accent_color: ["violet", "blue", "emerald", "amber", "rose", "cyan"],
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
