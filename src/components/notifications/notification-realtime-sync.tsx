"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, MessageSquare, X } from "lucide-react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { playMessageSound, unlockMessageAudio, type MessageSound } from "@/lib/notification-sounds";

/**
 * Updates the unread badge and announces incoming messages in the active app.
 * Realtime payloads remain scoped by recipient and organization, with RLS applied.
 */
export function NotificationRealtimeSync({
  organizationId,
  userId,
  soundEnabled,
  sound,
  volume,
}: {
  organizationId: string;
  userId: string;
  soundEnabled: boolean;
  sound: MessageSound;
  volume: number;
}) {
  const router = useRouter();
  const [messageAlert, setMessageAlert] = useState(false);
  const [calendarAlert, setCalendarAlert] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let alertTimeout: ReturnType<typeof setTimeout> | undefined;
    const unlockAudio = () => unlockMessageAudio();
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    window.addEventListener("keydown", unlockAudio, { once: true });
    const channel = supabase
      .channel(`dailyflow-notifications:${organizationId}:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "communication_notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as {
            organization_id?: string;
            recipient_id?: string;
            notification_type?: string;
          };
          if (
            notification.organization_id === organizationId &&
            notification.recipient_id === userId
          ) {
            if (notification.notification_type === "new_message") {
              setMessageAlert(true);
              if (alertTimeout) clearTimeout(alertTimeout);
              alertTimeout = setTimeout(() => setMessageAlert(false), 6500);
              if (soundEnabled) playMessageSound(sound, volume);
            }
            router.refresh();
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "communication_notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as {
            organization_id?: string;
            recipient_id?: string;
          };
          if (
            notification.organization_id === organizationId &&
            notification.recipient_id === userId
          ) {
            router.refresh();
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "calendar_notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as {
            organization_id?: string;
            recipient_id?: string;
            title?: string;
          };
          if (notification.organization_id === organizationId && notification.recipient_id === userId) {
            setCalendarAlert(notification.title ?? "Un événement approche");
            if (typeof Notification !== "undefined" && Notification.permission === "granted") {
              new Notification("Rappel du calendrier", {
                body: notification.title ?? "Un événement approche",
                tag: "dailyflow-calendar-" + (payload.new as { id?: string }).id,
              });
            }
            if (alertTimeout) clearTimeout(alertTimeout);
            alertTimeout = setTimeout(() => setCalendarAlert(null), 8000);
            if (soundEnabled) playMessageSound(sound, volume);
            router.refresh();
          }
        },
      )
      .subscribe();

    return () => {
      if (alertTimeout) clearTimeout(alertTimeout);
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      void supabase.removeChannel(channel);
    };
  }, [organizationId, router, userId, soundEnabled, sound, volume]);

  return messageAlert || calendarAlert ? (
    <div className="fixed right-4 top-20 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-primary/30 bg-card p-4 shadow-xl" role="status" aria-live="polite">
      <span className="rounded-lg bg-primary/10 p-2 text-primary">{calendarAlert ? <CalendarDays className="size-5" /> : <MessageSquare className="size-5" />}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{calendarAlert ? "Rappel du calendrier" : "Nouveau message reçu"}</p>
        <p className="text-sm text-muted-foreground">{calendarAlert ?? "Vous avez reçu un message dans DailyFlow Connect."}</p>
        <Link href={calendarAlert ? "/notifications" : "/notifications?priority=messages&view=unread"} className="mt-2 inline-block text-sm font-medium text-primary underline underline-offset-4">Consulter la notification</Link>
      </div>
      <button type="button" onClick={() => { setMessageAlert(false); setCalendarAlert(null); }} className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Fermer l’alerte"><X className="size-4" /></button>
    </div>
  ) : null;
}
