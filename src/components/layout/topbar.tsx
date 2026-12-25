import Link from "next/link";
import { MapPinned, Palette } from "lucide-react";

import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { LocationSwitcher } from "@/components/organizations/location-switcher";
import { OrganizationSwitcher } from "@/components/organizations/organization-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import type { LocationSummary, OrganizationSummary } from "@/lib/organizations";

export function Topbar({
  userEmail,
  organizations,
  activeOrganizationId,
  locations,
  activeLocationId,
  unreadNotificationCount = 0,
  canOpenNotifications = false,
  canReadGoalNotifications = false,
  canReadConnectNotifications = false,
  canReadCalendarNotifications = false,
  canReadTaskNotifications = false,
  canOpenLocations = false,
  organizationId,
  userId,
}: {
  userEmail?: string;
  organizations: OrganizationSummary[];
  activeOrganizationId: string;
  locations: LocationSummary[];
  activeLocationId?: string;
  unreadNotificationCount?: number;
  canOpenNotifications?: boolean;
  canReadGoalNotifications?: boolean;
  canReadConnectNotifications?: boolean;
  canReadCalendarNotifications?: boolean;
  canReadTaskNotifications?: boolean;
  canOpenLocations?: boolean;
  organizationId: string;
  userId: string;
}) {
  const showMobileContext = organizations.length > 1 || locations.length > 1;

  return (
    <header className="sticky top-0 z-20 border-b bg-background/80 px-4 backdrop-blur md:px-8">
      <div className="flex h-14 items-center justify-between gap-3">
        <Brand className="md:hidden" />
        <div className="hidden min-w-0 items-center gap-3 md:flex">
          <OrganizationSwitcher
            organizations={organizations}
            activeOrganizationId={activeOrganizationId}
          />
          <LocationSwitcher locations={locations} activeLocationId={activeLocationId} />
          {canOpenLocations ? (
            <Link
              href="/locations"
              className="hidden items-center gap-1 text-xs text-muted-foreground hover:text-foreground xl:inline-flex"
            >
              Gérer les sites
            </Link>
          ) : null}
          {userEmail ? (
            <span className="hidden max-w-[180px] truncate text-xs text-muted-foreground 2xl:block">
              {userEmail}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          {canOpenLocations ? (
            <Link
              href="/locations"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
              aria-label="Gérer les établissements"
              title="Gérer les établissements"
            >
              <MapPinned className="size-4" />
            </Link>
          ) : null}
          {canOpenNotifications ? (
            <NotificationBell initialCount={unreadNotificationCount} organizationId={organizationId} userId={userId} includeGoalNotifications={canReadGoalNotifications} includeCommunicationNotifications={canReadConnectNotifications} includeCalendarNotifications={canReadCalendarNotifications} includeTaskNotifications={canReadTaskNotifications} />
          ) : null}
          <Link href="/preferences" className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Personnaliser mon interface" title="Personnaliser mon interface"><Palette className="size-4" aria-hidden="true" /></Link>
          <ThemeToggle />
          <SignOutButton />
        </div>
      </div>
      {showMobileContext ? (
        <div className="flex items-center gap-2 pb-2 md:hidden">
          <OrganizationSwitcher
            compact
            organizations={organizations}
            activeOrganizationId={activeOrganizationId}
          />
          <LocationSwitcher
            compact
            locations={locations}
            activeLocationId={activeLocationId}
          />
        </div>
      ) : null}
    </header>
  );
}
