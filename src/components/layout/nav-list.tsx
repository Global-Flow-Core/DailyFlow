"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { MODULE_GROUPS, isActivePath, modulesInGroup, moduleHref } from "@/config/modules";
import { cn } from "@/lib/utils";

/** Liste des modules groupés, partagée par la barre latérale et le menu mobile. */
export function NavList({ onNavigate, allowedModuleSlugs }: { onNavigate?: () => void; allowedModuleSlugs: string[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigation principale" className="flex flex-col gap-6 px-3 pb-6">
      {MODULE_GROUPS.map((group) => (
        <div key={group.key}>
          {modulesInGroup(group.key).some((mod) => allowedModuleSlugs.includes(mod.slug)) ? <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
            {group.label}
          </p> : null}
          {modulesInGroup(group.key).some((mod) => allowedModuleSlugs.includes(mod.slug)) ? <ul className="flex flex-col gap-1">
            {modulesInGroup(group.key).filter((mod) => allowedModuleSlugs.includes(mod.slug)).map((mod) => {
              const href = moduleHref(mod);
              const active = isActivePath(pathname, href) || (mod.slug === "settings" && ["/permissions", "/notifications"].some((path) => isActivePath(pathname, path)));
              const Icon = mod.icon;
              return (
                <li key={mod.slug}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary",
                      active
                        ? "bg-sidebar-accent font-semibold text-white shadow-sm"
                        : "text-sidebar-foreground/75 hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-white",
                    )}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-full bg-sidebar-primary shadow-[0_0_12px_var(--sidebar-primary)]"
                      />
                    ) : null}
                    <Icon
                      className={cn(
                        "size-4 shrink-0 transition-transform duration-200",
                        active ? "text-sidebar-primary" : "group-hover:scale-110",
                      )}
                      aria-hidden="true"
                    />
                    {mod.label}
                  </Link>
                </li>
              );
            })}
          </ul> : null}
        </div>
      ))}
    </nav>
  );
}
