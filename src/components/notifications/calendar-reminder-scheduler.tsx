"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

type ReminderEvent = {
  id: string;
  title: string;
  starts_at: string;
  reminder_minutes: number;
};

type PermissionState = "default" | "granted" | "denied" | "unsupported";

export function CalendarReminderScheduler({ events }: { events: ReminderEvent[] }) {
  const [permission, setPermission] = useState<PermissionState>(() => {
    if (typeof Notification === "undefined") return "unsupported";
    return Notification.permission;
  });

  useEffect(() => {
    if (!events.length) return;
    const supabase = createClient();
    const timers = events
      .filter((event) => event.reminder_minutes > 0)
      .map((event) => {
        const reminderAt = new Date(event.starts_at).getTime() - event.reminder_minutes * 60_000;
        const delay = Math.max(0, reminderAt - Date.now());
        return window.setTimeout(async () => {
          await supabase.rpc("deliver_calendar_reminder", { p_event_id: event.id });
        }, delay);
      });

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [events]);

  async function enableNotifications() {
    if (typeof Notification === "undefined") {
      setPermission("unsupported");
      return;
    }
    const nextPermission = await Notification.requestPermission();
    setPermission(nextPermission);
  }

  if (permission === "unsupported" || permission === "denied") {
    return (
      <p className="text-xs text-muted-foreground">
        {permission === "denied"
          ? "Les notifications du navigateur sont bloquées. Les rappels restent visibles dans DailyFlow lorsque l’application est ouverte."
          : "Ce navigateur ne prend pas en charge les notifications système."}
      </p>
    );
  }

  if (permission === "granted") return null;

  return (
    <div className="fixed bottom-20 right-4 z-40 max-w-xs rounded-xl border bg-card p-3 shadow-lg md:bottom-5">
      <p className="text-sm font-medium">Recevoir les alertes du calendrier</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Autorisez les notifications du navigateur pour voir les rappels lorsque DailyFlow est ouvert en arrière-plan.
      </p>
      <button
        type="button"
        onClick={enableNotifications}
        className="mt-2 inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
      >
        <BellRing className="size-3.5" />
        Activer les notifications
      </button>
    </div>
  );
}
