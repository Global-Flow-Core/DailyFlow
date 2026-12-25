import { Suspense, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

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
  const [permissionCodes, appearanceResult] = await Promise.all([
    getUserPermissionCodes(supabase, activeOrganization.id, user.id),
    supabase.from("user_interface_preferences")
      .select("color_mode, accent_color, interface_style, density, sidebar_style, message_sound_enabled, message_sound, message_sound_volume")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  const savedAppearance = appearanceResult.data;
  const appearance = { ...DEFAULT_INTERFACE_PREFERENCES, ...(savedAppearance ?? {}) } as InterfacePreferences;
  const allowedModuleSlugs = MODULES.filter((module) => permissionCodes.has(moduleReadPermission(module.slug))).map((module) => module.slug);
  // Permissions and notifications have dedicated entry points (settings and topbar).
  // Expenses and revenues remain normal modules and must appear when authorized.
  const navigationModuleSlugs = allowedModuleSlugs.filter((slug) => !["permissions", "notifications"].includes(slug));
  const canOpenNotifications = allowedModuleSlugs.includes("notifications");
  const canOpenLocations = allowedModuleSlugs.includes("locations");
  let unreadNotificationCount = 0;
  if (canOpenNotifications) {
    const [connectCount, calendarCount, goalsCount, tasksCount] = await Promise.all([
      permissionCodes.has("connect.read")
        ? supabase.from("communication_notifications").select("id", { count: "exact", head: true })
            .eq("organization_id", activeOrganization.id).eq("recipient_id", user.id).is("read_at", null)
        : Promise.resolve({ count: 0, error: null }),
      permissionCodes.has("calendar.read")
        ? supabase.from("calendar_notifications").select("id", { count: "exact", head: true })
            .eq("organization_id", activeOrganization.id).eq("recipient_id", user.id).is("read_at", null)
        : Promise.resolve({ count: 0, error: null }),
      permissionCodes.has("goals.read")
        ? supabase.from("goal_notifications").select("id", { count: "exact", head: true })
            .eq("organization_id", activeOrganization.id).eq("recipient_id", user.id).is("read_at", null)
        : Promise.resolve({ count: 0, error: null }),
      permissionCodes.has("tasks.read") ? supabase.from("task_notifications").select("id", { count: "exact", head: true }).eq("organization_id", activeOrganization.id).eq("recipient_id", user.id).is("read_at", null) : Promise.resolve({ count: 0, error: null }),
    ]);
    unreadNotificationCount = (connectCount.error ? 0 : connectCount.count ?? 0)
      + (calendarCount.error ? 0 : calendarCount.count ?? 0)
      + (goalsCount.error ? 0 : goalsCount.count ?? 0)
      + (tasksCount.error ? 0 : tasksCount.count ?? 0);
  }

  return (
    <UserAppearanceProvider preferences={appearance}>
    {permissionCodes.has("calendar.read") ? <CalendarReminderScheduler organizationId={activeOrganization.id} /> : null}
    {canOpenNotifications && (permissionCodes.has("connect.read") || permissionCodes.has("calendar.read") || permissionCodes.has("goals.read") || permissionCodes.has("tasks.read")) ? (
      <NotificationRealtimeSync
        organizationId={activeOrganization.id}
        userId={user.id}
        soundEnabled={savedAppearance?.message_sound_enabled ?? true}
        sound={(savedAppearance?.message_sound ?? "chime") as MessageSound}
        volume={savedAppearance?.message_sound_volume ?? 65}
        canReadConnect={permissionCodes.has("connect.read")}
        canReadCalendar={permissionCodes.has("calendar.read")}
        canReadGoals={permissionCodes.has("goals.read")}
        canReadTasks={permissionCodes.has("tasks.read")}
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
          canReadGoalNotifications={permissionCodes.has("goals.read")}
          canReadConnectNotifications={permissionCodes.has("connect.read")}
          canReadCalendarNotifications={permissionCodes.has("calendar.read")}
          canReadTaskNotifications={permissionCodes.has("tasks.read")}
          canOpenLocations={canOpenLocations}
          organizationId={activeOrganization.id}
          userId={user.id}
        />
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          <div className="df-page-enter mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
      <MobileNav allowedModuleSlugs={navigationModuleSlugs} />
    </div>
    </UserAppearanceProvider>
  );
}

function ProtectedLoading() {
  return (
    <div className="min-h-screen bg-background" role="status" aria-label="Préparation de DailyFlow">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r bg-card/40 p-5 lg:block">
          <Skeleton className="mb-10 h-9 w-36 rounded-lg" />
          <div className="space-y-3">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 rounded-lg px-2 py-2">
                <Skeleton className="size-8 rounded-lg" />
                <Skeleton className={`h-3.5 ${index % 3 === 0 ? "w-28" : "w-24"}`} />
              </div>
            ))}
          </div>
          <div className="mt-10 rounded-xl border p-3">
            <Skeleton className="mb-3 h-3 w-24" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between border-b px-4 sm:px-6">
            <Skeleton className="h-8 w-32 rounded-lg lg:hidden" />
            <Skeleton className="hidden h-4 w-44 lg:block" />
            <div className="flex items-center gap-2">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="size-9 rounded-full" />
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 md:px-8 md:py-8">
            <div className="space-y-2">
              <Skeleton className="h-8 w-56 max-w-full" />
              <Skeleton className="h-4 w-80 max-w-full" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-28 rounded-xl" />
              ))}
            </div>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
              <Skeleton className="h-64 rounded-xl" />
              <Skeleton className="h-64 rounded-xl" />
            </div>
            <Skeleton className="h-40 rounded-xl" />
          </main>
        </div>
      </div>
      <span className="sr-only">Connexion à votre espace et préparation de vos données…</span>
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
