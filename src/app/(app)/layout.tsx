import { Suspense, type ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Topbar } from "@/components/layout/topbar";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserPermissionCodes } from "@/lib/permissions";
import { MODULES, moduleReadPermission } from "@/config/modules";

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
  const allowedModuleSlugs = MODULES.filter((module) => permissionCodes.has(moduleReadPermission(module.slug))).map((module) => module.slug);

  return (
    <div className="flex min-h-screen">
      <AppSidebar allowedModuleSlugs={allowedModuleSlugs} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          userEmail={user.email ?? undefined}
          organizations={organizations}
          activeOrganizationId={activeOrganization.id}
          locations={locations}
          activeLocationId={activeLocation?.id}
        />
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
      <MobileNav allowedModuleSlugs={allowedModuleSlugs} />
    </div>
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
