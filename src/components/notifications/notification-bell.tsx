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
}: {
  initialCount: number;
  organizationId: string;
  userId: string;
  includeGoalNotifications?: boolean;
}) {
  const scope = organizationId + ":" + userId;
  const [countState, setCountState] = useState({ scope, count: initialCount });
  const count = countState.scope === scope ? countState.count : initialCount;

  useEffect(() => {
    const currentScope = organizationId + ":" + userId;
    const supabase = createClient();
    const channel = supabase.channel("dailyflow-notification-count:" + currentScope);

    const tables = includeGoalNotifications
      ? ["communication_notifications", "calendar_notifications", "goal_notifications"] as const
      : ["communication_notifications", "calendar_notifications"] as const;
    for (const table of tables) {
      channel
        .on("postgres_changes", {
          event: "INSERT",
          schema: "public",
          table,
          filter: "recipient_id=eq." + userId,
        }, (payload) => {
          const row = payload.new as { organization_id?: string; recipient_id?: string; read_at?: string | null };
          if (row.organization_id === organizationId && row.recipient_id === userId && !row.read_at) {
            setCountState((current) => ({ scope: currentScope, count: (current.scope === currentScope ? current.count : initialCount) + 1 }));
          }
        })
        .on("postgres_changes", {
          event: "UPDATE",
          schema: "public",
          table,
          filter: "recipient_id=eq." + userId,
        }, (payload) => {
          const row = payload.new as { organization_id?: string; recipient_id?: string; read_at?: string | null };
          if (row.organization_id === organizationId && row.recipient_id === userId && row.read_at) {
            setCountState((current) => ({ scope: currentScope, count: Math.max(0, (current.scope === currentScope ? current.count : initialCount) - 1) }));
          }
        });
    }

    channel.subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [includeGoalNotifications, initialCount, organizationId, userId]);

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
