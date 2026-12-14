import Link from "next/link";
import { Bell, MapPinned, Palette } from "lucide-react";

import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { LocationSwitcher } from "@/components/organizations/location-switcher";
import { OrganizationSwitcher } from "@/components/organizations/organization-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import type { LocationSummary, OrganizationSummary } from "@/lib/organizations";

export function Topbar({
  userEmail,
  organizations,
  activeOrganizationId,
  locations,
  activeLocationId,
  unreadNotificationCount = 0,
  canOpenNotifications = false,
}: {
  userEmail?: string;
  organizations: OrganizationSummary[];
  activeOrganizationId: string;
  locations: LocationSummary[];
  activeLocationId?: string;
  unreadNotificationCount?: number;
  canOpenNotifications?: boolean;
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
          <Link
            href="/locations"
            className="hidden items-center gap-1 text-xs text-muted-foreground hover:text-foreground xl:inline-flex"
          >
            Gérer les sites
          </Link>
          {userEmail ? (
            <span className="hidden max-w-[180px] truncate text-xs text-muted-foreground 2xl:block">
              {userEmail}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/locations"
            className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
            aria-label="Gérer les établissements"
            title="Gérer les établissements"
          >
            <MapPinned className="size-4" />
          </Link>
          {canOpenNotifications ? (
            <Link
              href="/notifications"
              className="relative inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label={unreadNotificationCount > 0 ? "Notifications, " + unreadNotificationCount + " non lues" : "Notifications"}
              title="Notifications"
            >
              <Bell className="size-4" aria-hidden="true" />
              {unreadNotificationCount > 0 ? (
                <span className="absolute right-0.5 top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-semibold leading-none text-destructive-foreground">
                  {unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
                </span>
              ) : null}
            </Link>
          ) : null}
          <Link href="/preferences" className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Personnaliser mon interface" title="Personnaliser mon interface"><Palette className="size-4" aria-hidden="true" /></Link>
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
