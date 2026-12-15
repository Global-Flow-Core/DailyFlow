import { Suspense, type ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Topbar } from "@/components/layout/topbar";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserPermissionCodes } from "@/lib/permissions";
import { MODULES, moduleReadPermission } from "@/config/modules";
import { UserAppearanceProvider } from "@/components/user-appearance-provider";
import { NotificationRealtimeSync } from "@/components/notifications/notification-realtime-sync";
import { CalendarReminderScheduler } from "@/components/notifications/calendar-reminder-scheduler";
import { DEFAULT_INTERFACE_PREFERENCES, type InterfacePreferences } from "@/lib/interface-preferences";
import type { MessageSound } from "@/lib/notification-sounds";

// Les contrôles de session ne doivent pas être pré-rendus dans le shell public.
export const instant = false;

async function ProtectedApplication({ children }: { children: ReactNode }) {
  const {
    user,
    organizations,
    activeOrganization,
    locations,
    activeLocation,
    supabase,
  } = await getActiveBusinessContext();
  const permissionCodes = await getUserPermissionCodes(supabase, activeOrganization.id, user.id);
  const { data: savedAppearance } = await supabase.from("user_interface_preferences").select("color_mode, accent_color, interface_style, density, sidebar_style, message_sound_enabled, message_sound, message_sound_volume").eq("user_id", user.id).maybeSingle();
  const appearance = { ...DEFAULT_INTERFACE_PREFERENCES, ...(savedAppearance ?? {}) } as InterfacePreferences;
  const { data: reminderEvents } = permissionCodes.has("calendar.read")
    ? await supabase.from("calendar_events")
        .select("id,title,starts_at,reminder_minutes")
        .eq("organization_id", activeOrganization.id)
        .eq("status", "scheduled")
        .gte("starts_at", new Date().toISOString())
        .lt("starts_at", new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString())
        .order("starts_at", { ascending: true })
        .limit(100)
    : { data: [] };
  const allowedModuleSlugs = MODULES.filter((module) => permissionCodes.has(moduleReadPermission(module.slug))).map((module) => module.slug);
  const navigationModuleSlugs = allowedModuleSlugs.filter((slug) => !["permissions", "notifications", "expenses", "revenues"].includes(slug));
  const canOpenNotifications = allowedModuleSlugs.includes("notifications");
  let unreadNotificationCount = 0;
  if (canOpenNotifications) {
    const [connectCount, calendarCount] = await Promise.all([
      permissionCodes.has("connect.read")
        ? supabase.from("communication_notifications").select("id", { count: "exact", head: true })
            .eq("organization_id", activeOrganization.id).eq("recipient_id", user.id).is("read_at", null)
        : Promise.resolve({ count: 0, error: null }),
      permissionCodes.has("calendar.read")
        ? supabase.from("calendar_notifications").select("id", { count: "exact", head: true })
            .eq("organization_id", activeOrganization.id).eq("recipient_id", user.id).is("read_at", null)
        : Promise.resolve({ count: 0, error: null }),
    ]);
    unreadNotificationCount = (connectCount.error ? 0 : connectCount.count ?? 0)
      + (calendarCount.error ? 0 : calendarCount.count ?? 0);
  }

  return (
    <UserAppearanceProvider preferences={appearance}>
    {permissionCodes.has("calendar.read") ? <CalendarReminderScheduler events={reminderEvents ?? []} /> : null}
    {canOpenNotifications && (permissionCodes.has("connect.read") || permissionCodes.has("calendar.read")) ? (
      <NotificationRealtimeSync
        organizationId={activeOrganization.id}
        userId={user.id}
        soundEnabled={savedAppearance?.message_sound_enabled ?? true}
        sound={(savedAppearance?.message_sound ?? "chime") as MessageSound}
        volume={savedAppearance?.message_sound_volume ?? 65}
      />
    ) : null}
    <div className="flex min-h-screen">
      <AppSidebar allowedModuleSlugs={navigationModuleSlugs} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          userEmail={user.email ?? undefined}
          organizations={organizations}
          activeOrganizationId={activeOrganization.id}
          locations={locations}
          activeLocationId={activeLocation?.id}
          unreadNotificationCount={unreadNotificationCount}
          canOpenNotifications={canOpenNotifications}
        />
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
      <MobileNav allowedModuleSlugs={navigationModuleSlugs} />
    </div>
    </UserAppearanceProvider>
  );
}

function ProtectedLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="h-2 w-32 animate-pulse rounded-full bg-primary/20" />
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ProtectedLoading />}>
      <ProtectedApplication>{children}</ProtectedApplication>
    </Suspense>
  );
}
