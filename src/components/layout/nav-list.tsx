"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { MODULE_GROUPS, isActivePath, modulesInGroup, moduleHref } from "@/config/modules";
import { cn } from "@/lib/utils";

/** Liste des modules groupés, partagée par la barre latérale et le menu mobile. */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigation principale" className="flex flex-col gap-6 px-3 pb-6">
      {MODULE_GROUPS.map((group) => (
        <div key={group.key}>
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
            {group.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {modulesInGroup(group.key).map((mod) => {
              const href = moduleHref(mod);
              const active = isActivePath(pathname, href);
              const Icon = mod.icon;
              return (
                <li key={mod.slug}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-sidebar-accent font-medium text-white"
                        : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-white",
                    )}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-sidebar-primary"
                      />
                    ) : null}
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {mod.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
