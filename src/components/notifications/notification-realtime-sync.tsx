"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, MessageSquare, Target, X } from "lucide-react";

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
  canReadConnect,
  canReadCalendar,
  canReadGoals,
}: {
  organizationId: string;
  userId: string;
  soundEnabled: boolean;
  sound: MessageSound;
  volume: number;
  canReadConnect: boolean;
  canReadCalendar: boolean;
  canReadGoals: boolean;
}) {
  const [messageAlert, setMessageAlert] = useState(false);
  const [calendarAlert, setCalendarAlert] = useState<string | null>(null);
  const [goalAlert, setGoalAlert] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let messageTimeout: ReturnType<typeof setTimeout> | undefined;
    let calendarTimeout: ReturnType<typeof setTimeout> | undefined;
    let goalTimeout: ReturnType<typeof setTimeout> | undefined;
    const unlockAudio = () => unlockMessageAudio();
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    window.addEventListener("keydown", unlockAudio, { once: true });
    const channel = supabase.channel(`dailyflow-notifications:${organizationId}:${userId}`);

    if (canReadConnect) {
      channel.on(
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
          if (notification.organization_id === organizationId && notification.recipient_id === userId && notification.notification_type === "new_message") {
            setMessageAlert(true);
            if (messageTimeout) clearTimeout(messageTimeout);
            messageTimeout = setTimeout(() => setMessageAlert(false), 6500);
            if (soundEnabled) playMessageSound(sound, volume);
          }
        },
      );
    }

    if (canReadCalendar) {
      channel.on(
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
            if (calendarTimeout) clearTimeout(calendarTimeout);
            calendarTimeout = setTimeout(() => setCalendarAlert(null), 8000);
            if (soundEnabled) playMessageSound(sound, volume);
          }
        },
      );
    }

    if (canReadGoals) {
      channel.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "goal_notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as {
            organization_id?: string;
            recipient_id?: string;
            title?: string;
          };
          if (notification.organization_id === organizationId && notification.recipient_id === userId) {
            setGoalAlert(notification.title ?? "Une mise à jour concerne un objectif");
            if (goalTimeout) clearTimeout(goalTimeout);
            goalTimeout = setTimeout(() => setGoalAlert(null), 8000);
            if (soundEnabled) playMessageSound(sound, volume);
          }
        },
      );
    }

    channel.subscribe();

    return () => {
      if (messageTimeout) clearTimeout(messageTimeout);
      if (calendarTimeout) clearTimeout(calendarTimeout);
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      void supabase.removeChannel(channel);
    };
  }, [organizationId, userId, soundEnabled, sound, volume, canReadConnect, canReadCalendar, canReadGoals]);

  return messageAlert || calendarAlert || goalAlert ? (
    <div className="fixed inset-x-3 top-16 z-50 flex items-start gap-3 rounded-xl border border-primary/30 bg-card p-4 shadow-xl sm:inset-x-auto sm:right-4 sm:top-20 sm:w-full sm:max-w-sm" role="status" aria-live="polite">
      <span className="rounded-lg bg-primary/10 p-2 text-primary">{calendarAlert ? <CalendarDays className="size-5" /> : goalAlert ? <Target className="size-5" /> : <MessageSquare className="size-5" />}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{calendarAlert ? "Rappel du calendrier" : goalAlert ? "Alerte sur un objectif" : "Nouveau message reçu"}</p>
        <p className="text-sm text-muted-foreground">{calendarAlert ?? goalAlert ?? "Vous avez reçu un message dans DailyFlow Connect."}</p>
        <Link href={calendarAlert || goalAlert ? "/notifications" : "/notifications?priority=messages&view=unread"} className="mt-2 inline-block text-sm font-medium text-primary underline underline-offset-4">Consulter la notification</Link>
      </div>
      <button type="button" onClick={() => { setMessageAlert(false); setCalendarAlert(null); setGoalAlert(null); }} className="min-h-11 min-w-11 rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted" aria-label="Fermer l’alerte"><X className="size-4" /></button>
    </div>
  ) : null;
}
