"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarDays, MessageSquare, Target, Vote, X } from "lucide-react";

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
  canReadTasks,
}: {
  organizationId: string;
  userId: string;
  soundEnabled: boolean;
  sound: MessageSound;
  volume: number;
  canReadConnect: boolean;
  canReadCalendar: boolean;
  canReadGoals: boolean;
  canReadTasks: boolean;
}) {
  const [messageAlert, setMessageAlert] = useState(false);
  const [priorityAlert, setPriorityAlert] = useState<"announcement" | "poll" | null>(null);
  const [calendarAlert, setCalendarAlert] = useState<string | null>(null);
  const [goalAlert, setGoalAlert] = useState<string | null>(null);
  const [goalAlertType, setGoalAlertType] = useState<string | null>(null);
  const [taskAlert, setTaskAlert] = useState<string | null>(null);
  const [taskAlertType, setTaskAlertType] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let messageTimeout: ReturnType<typeof setTimeout> | undefined;
    let priorityTimeout: ReturnType<typeof setTimeout> | undefined;
    let calendarTimeout: ReturnType<typeof setTimeout> | undefined;
    let goalTimeout: ReturnType<typeof setTimeout> | undefined;
    let taskTimeout: ReturnType<typeof setTimeout> | undefined;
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
          if (notification.organization_id !== organizationId || notification.recipient_id !== userId) return;
          if (notification.notification_type === "announcement" || notification.notification_type === "new_poll") {
            const alertType = notification.notification_type === "announcement" ? "announcement" : "poll";
            setPriorityAlert(alertType);
            if (priorityTimeout) clearTimeout(priorityTimeout);
            priorityTimeout = setTimeout(() => setPriorityAlert(null), 10000);
            if (typeof Notification !== "undefined" && Notification.permission === "granted") {
              new Notification(alertType === "announcement" ? "Annonce importante" : "Nouveau sondage", {
                body: alertType === "announcement"
                  ? "Une annonce officielle vient d'être publiée dans votre espace."
                  : "Un nouveau sondage attend votre participation.",
                tag: "dailyflow-connect-" + (payload.new as { id?: string }).id,
              });
            }
          } else if (notification.notification_type === "new_message") {
            setMessageAlert(true);
            if (messageTimeout) clearTimeout(messageTimeout);
      if (priorityTimeout) clearTimeout(priorityTimeout);
      if (goalTimeout) clearTimeout(goalTimeout);
            messageTimeout = setTimeout(() => setMessageAlert(false), 6500);
          } else {
            return;
          }
          if (soundEnabled) playMessageSound(sound, volume);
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

    if (canReadTasks) {
      channel.on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "task_notifications", filter: "recipient_id=eq." + userId },
        (payload) => {
          const notification = payload.new as { organization_id?: string; recipient_id?: string; title?: string; message?: string; notification_type?: string };
          if (notification.organization_id !== organizationId || notification.recipient_id !== userId) return;
          setTaskAlert(notification.message ?? notification.title ?? "Une tâche nécessite votre attention.");
          setTaskAlertType(notification.notification_type ?? null);
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(notification.notification_type === "task_overdue" ? "Tâche en retard" : "Échéance de tâche proche", {
              body: notification.message ?? notification.title ?? "Consultez vos tâches DailyFlow.",
              tag: "dailyflow-task-" + (payload.new as { id?: string }).id,
            });
          }
          if (taskTimeout) clearTimeout(taskTimeout);
          taskTimeout = setTimeout(() => setTaskAlert(null), 9000);
          if (soundEnabled) playMessageSound(sound, volume);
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
            message?: string;
            notification_type?: string;
          };
          if (notification.organization_id === organizationId && notification.recipient_id === userId) {
            setGoalAlert(notification.message ?? notification.title ?? "Une mise à jour concerne un objectif");
            setGoalAlertType(notification.notification_type ?? null);
            if (notification.notification_type === "goal_overdue" || notification.notification_type === "goal_due_soon" || notification.notification_type === "goal_team_risk") {
              if (typeof Notification !== "undefined" && Notification.permission === "granted") {
                new Notification(notification.title ?? "Alerte sur un objectif", {
                  body: notification.message ?? "Une échéance nécessite votre attention.",
                  tag: "dailyflow-goal-" + (payload.new as { id?: string }).id,
                });
              }
            }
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
      if (priorityTimeout) clearTimeout(priorityTimeout);
      if (calendarTimeout) clearTimeout(calendarTimeout);
      if (goalTimeout) clearTimeout(goalTimeout);
      if (taskTimeout) clearTimeout(taskTimeout);
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      void supabase.removeChannel(channel);
    };
  }, [organizationId, userId, soundEnabled, sound, volume, canReadConnect, canReadCalendar, canReadGoals, canReadTasks]);

  return messageAlert || priorityAlert || calendarAlert || goalAlert || taskAlert ? (
    <div className="fixed inset-x-3 top-16 z-50 flex items-start gap-3 rounded-xl border border-primary/30 bg-card p-4 shadow-xl sm:inset-x-auto sm:right-4 sm:top-20 sm:w-full sm:max-w-sm" role="status" aria-live="polite">
      <span className="rounded-lg bg-primary/10 p-2 text-primary">{taskAlert ? <AlertTriangle className="size-5" /> : calendarAlert ? <CalendarDays className="size-5" /> : goalAlert ? (goalAlertType === "goal_overdue" || goalAlertType === "goal_due_soon" || goalAlertType === "goal_team_risk" ? <AlertTriangle className="size-5" /> : <Target className="size-5" />) : priorityAlert === "announcement" ? <AlertTriangle className="size-5" /> : priorityAlert === "poll" ? <Vote className="size-5" /> : <MessageSquare className="size-5" />}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{taskAlert ? (taskAlertType === "task_overdue" ? "Tâche en retard" : "Échéance de tâche proche") : calendarAlert ? "Rappel du calendrier" : goalAlert ? (goalAlertType === "goal_overdue" ? "Objectif en retard" : goalAlertType === "goal_due_soon" ? "Échéance proche" : goalAlertType === "goal_team_risk" ? "Objectif collectif à surveiller" : "Alerte sur un objectif") : priorityAlert === "announcement" ? "Annonce importante" : priorityAlert === "poll" ? "Nouveau sondage" : "Nouveau message reçu"}</p>
        <p className="text-sm text-muted-foreground">{taskAlert ?? calendarAlert ?? goalAlert ?? (priorityAlert === "announcement" ? "Une annonce officielle vient d’être publiée dans votre espace." : priorityAlert === "poll" ? "Un nouveau sondage attend votre participation." : "Vous avez reçu un message dans DailyFlow Connect.")}</p>
        <Link href={taskAlert ? "/notifications?category=tasks&view=unread" : calendarAlert ? "/notifications?category=calendar&view=unread" : goalAlert ? "/notifications?category=goals&view=unread" : priorityAlert === "announcement" ? "/notifications?category=connect&priority=important&view=unread" : priorityAlert === "poll" ? "/notifications?category=connect&priority=polls&view=unread" : "/notifications?category=connect&priority=messages&view=unread"} className="mt-2 inline-block text-sm font-medium text-primary underline underline-offset-4">Consulter la notification</Link>
      </div>
      <button type="button" onClick={() => { setMessageAlert(false); setPriorityAlert(null); setCalendarAlert(null); setGoalAlert(null); setGoalAlertType(null); setTaskAlert(null); setTaskAlertType(null); }} className="min-h-11 min-w-11 rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted" aria-label="Fermer l’alerte"><X className="size-4" /></button>
    </div>
  ) : null;
}
