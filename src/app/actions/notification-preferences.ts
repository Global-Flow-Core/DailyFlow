"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const sounds = ["chime", "soft", "digital", "pulse", "bell"] as const;

export async function saveNotificationPreferences(formData: FormData) {
  const context = await getActiveBusinessContext();
  const sound = String(formData.get("message_sound") ?? "");
  const volume = Number(formData.get("message_sound_volume"));
  if (!sounds.includes(sound as (typeof sounds)[number]) || !Number.isInteger(volume) || volume < 0 || volume > 100) {
    redirect("/preferences?error=notification-invalid");
  }

  const { error } = await context.supabase.from("user_interface_preferences").upsert({
    user_id: context.user.id,
    message_sound_enabled: formData.get("message_sound_enabled") === "true",
    message_sound: sound,
    message_sound_volume: volume,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });

  if (error) redirect("/preferences?error=notification-save");
  revalidatePath("/preferences");
  revalidatePath("/", "layout");
  redirect("/preferences?sound-saved=1");
}
