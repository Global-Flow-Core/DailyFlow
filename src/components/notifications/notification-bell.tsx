"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

export function NotificationBell({
  initialCount,
  organizationId,
  userId,
  includeGoalNotifications = false,
  includeCommunicationNotifications = false,
  includeCalendarNotifications = false,
  includeTaskNotifications = false,
}: {
  initialCount: number;
  organizationId: string;
  userId: string;
  includeGoalNotifications?: boolean;
  includeCommunicationNotifications?: boolean;
  includeCalendarNotifications?: boolean;
  includeTaskNotifications?: boolean;
}) {
  const scope = organizationId + ":" + userId;
  const [countState, setCountState] = useState({ scope, count: initialCount });
  const count = countState.scope === scope ? countState.count : initialCount;

  useEffect(() => {
    const currentScope = organizationId + ":" + userId;
    const supabase = createClient();
    let active = true;

    const refreshCount = async () => {
      const [connect, calendar, goals, tasks] = await Promise.all([
        includeCommunicationNotifications
          ? supabase.from("communication_notifications").select("id", { count: "exact", head: true })
              .eq("organization_id", organizationId).eq("recipient_id", userId).is("read_at", null)
          : Promise.resolve({ count: 0, error: null }),
        includeCalendarNotifications
          ? supabase.from("calendar_notifications").select("id", { count: "exact", head: true })
              .eq("organization_id", organizationId).eq("recipient_id", userId).is("read_at", null)
          : Promise.resolve({ count: 0, error: null }),
        includeGoalNotifications
          ? supabase.from("goal_notifications").select("id", { count: "exact", head: true })
              .eq("organization_id", organizationId).eq("recipient_id", userId).is("read_at", null)
          : Promise.resolve({ count: 0, error: null }),
        includeTaskNotifications ? supabase.from("task_notifications").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("recipient_id", userId).is("read_at", null) : Promise.resolve({ count: 0, error: null }),
      ]);
      if (!active || connect.error || calendar.error || goals.error || tasks.error) return;
      setCountState({
        scope: currentScope,
        count: (connect.count ?? 0) + (calendar.count ?? 0) + (goals.count ?? 0) + (tasks.count ?? 0),
      });
    };

    const channel = supabase.channel("dailyflow-notification-count:" + currentScope);
    const tables = [
      ...(includeCommunicationNotifications ? ["communication_notifications"] : []),
      ...(includeCalendarNotifications ? ["calendar_notifications"] : []),
      ...(includeGoalNotifications ? ["goal_notifications"] : []),
      ...(includeTaskNotifications ? ["task_notifications"] : []),
    ];
    for (const table of tables) {
      for (const event of ["INSERT", "UPDATE"] as const) {
        channel.on("postgres_changes", {
          event,
          schema: "public",
          table,
          filter: "recipient_id=eq." + userId,
        }, (payload) => {
          const row = payload.new as { organization_id?: string; recipient_id?: string };
          if (row.organization_id === organizationId && row.recipient_id === userId) {
            void refreshCount();
          }
        });
      }
    }

    channel.subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [includeCalendarNotifications, includeCommunicationNotifications, includeGoalNotifications, includeTaskNotifications, organizationId, userId]);

  return (
    <Link
      href="/notifications"
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      aria-label={count > 0 ? "Notifications, " + count + " non lues" : "Notifications"}
      title="Notifications"
    >
      <Bell className="size-4" aria-hidden="true" />
      {count > 0 ? (
        <span className="absolute right-0.5 top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-semibold leading-none text-destructive-foreground">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
