"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

/**
 * Keeps the notification history and topbar unread badge in sync.
 * Supabase Realtime still applies the table's SELECT RLS policies.
 */
export function NotificationRealtimeSync({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: string;
}) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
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
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [organizationId, router, userId]);

  return null;
}
