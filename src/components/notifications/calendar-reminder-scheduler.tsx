"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ReminderEvent = { id: string; title: string; starts_at: string; reminder_minutes: number };
type PermissionState = "default" | "granted" | "denied" | "unsupported";

export function CalendarReminderScheduler({ organizationId }: { organizationId: string }) {
  const [events, setEvents] = useState<ReminderEvent[]>([]);
  const [permission, setPermission] = useState<PermissionState>(() =>
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const load = async () => {
      const { data } = await supabase.from("calendar_events")
        .select("id,title,starts_at,reminder_minutes")
        .eq("organization_id", organizationId).eq("status", "scheduled")
        .gte("starts_at", new Date().toISOString())
        .lt("starts_at", new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString())
        .order("starts_at", { ascending: true }).limit(100);
      if (!cancelled) setEvents(data ?? []);
    };
    void load();
    const channel = supabase.channel("calendar-reminder-events:" + organizationId)
      .on("postgres_changes", { event: "*", schema: "public", table: "calendar_events", filter: "organization_id=eq." + organizationId }, () => { void load(); })
      .subscribe();
    return () => { cancelled = true; void supabase.removeChannel(channel); };
  }, [organizationId]);

  useEffect(() => {
    if (!events.length) return;
    const supabase = createClient();
    const timers = events.filter((event) => event.reminder_minutes > 0).map((event) => {
      const at = new Date(event.starts_at).getTime() - event.reminder_minutes * 60_000;
      return window.setTimeout(() => {
        void supabase.rpc("deliver_calendar_reminder", { p_event_id: event.id });
      }, Math.max(0, at - Date.now()));
    });
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [events]);

  async function enableNotifications() {
    if (typeof Notification === "undefined") return setPermission("unsupported");
    setPermission(await Notification.requestPermission());
  }

  if (permission === "unsupported" || permission === "denied") {
    return <p className="text-xs text-muted-foreground">{permission === "denied"
      ? "Les notifications du navigateur sont bloquées. Les rappels restent visibles dans DailyFlow lorsque l’application est ouverte."
      : "Ce navigateur ne prend pas en charge les notifications système."}</p>;
  }
  if (permission === "granted") return null;
  return (
    <div className="fixed bottom-[calc(10rem+env(safe-area-inset-bottom))] right-4 z-40 max-w-xs rounded-xl border bg-card p-3 shadow-lg md:bottom-5">
      <p className="text-sm font-medium">Recevoir les alertes du calendrier</p>
      <p className="mt-1 text-xs text-muted-foreground">Autorisez les notifications du navigateur pour voir les rappels lorsque DailyFlow est ouvert en arrière-plan.</p>
      <button type="button" onClick={enableNotifications} className="mt-2 inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
        <BellRing className="size-3.5" /> Activer les notifications
      </button>
    </div>
  );
}
