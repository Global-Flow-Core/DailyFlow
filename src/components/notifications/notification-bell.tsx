"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

export function NotificationBell({
  initialCount,
  organizationId,
  userId,
}: {
  initialCount: number;
  organizationId: string;
  userId: string;
}) {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    setCount(initialCount);
  }, [initialCount, organizationId, userId]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel("dailyflow-notification-count:" + organizationId + ":" + userId);

    for (const table of ["communication_notifications", "calendar_notifications"] as const) {
      channel
        .on("postgres_changes", {
          event: "INSERT",
          schema: "public",
          table,
          filter: "recipient_id=eq." + userId,
        }, (payload) => {
          const row = payload.new as { organization_id?: string; recipient_id?: string; read_at?: string | null };
          if (row.organization_id === organizationId && row.recipient_id === userId && !row.read_at) {
            setCount((current) => current + 1);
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
            setCount((current) => Math.max(0, current - 1));
          }
        });
    }

    channel.subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [organizationId, userId]);

  return (
    <Link
      href="/notifications"
      className="relative inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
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
