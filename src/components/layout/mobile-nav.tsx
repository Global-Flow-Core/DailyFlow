"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

import { Brand } from "@/components/brand";
import { NavList } from "@/components/layout/nav-list";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { getModuleBySlug, isActivePath, moduleHref } from "@/config/modules";
import { cn } from "@/lib/utils";

const PRIMARY_SLUGS = ["dashboard", "sales", "stock", "finances"] as const;

/** Barre de navigation basse (mobile) + menu complet dans un panneau latéral. */
export function MobileNav({ allowedModuleSlugs }: { allowedModuleSlugs: string[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const primary = PRIMARY_SLUGS.map((slug) => getModuleBySlug(slug)).filter(
    (m): m is NonNullable<typeof m> => m !== undefined && allowedModuleSlugs.includes(m.slug),
  );

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-30 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-20px_color-mix(in_oklch,var(--primary)_35%,transparent)] backdrop-blur-xl md:hidden"
      style={{ gridTemplateColumns: `repeat(${primary.length + 1}, minmax(0, 1fr))` }}
    >
      {primary.map((mod) => {
        const href = moduleHref(mod);
        const active = isActivePath(pathname, href);
        const Icon = mod.icon;
        return (
          <Link
            key={mod.slug}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex min-h-12 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-all duration-200 touch-manipulation focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
              active ? "text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active ? (
              <span aria-hidden="true" className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-primary" />
            ) : null}
            <Icon className={cn("size-5 transition-transform duration-200", active && "scale-110")} aria-hidden="true" />
            {mod.shortLabel ?? mod.label}
          </Link>
        );
      })}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            className="flex min-h-12 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <Menu className="size-5" aria-hidden="true" />
            Menu
          </button>
        </SheetTrigger>
        <SheetContent title="Menu">
          <div className="flex h-16 shrink-0 items-center px-6">
            <Brand tone="inverse" />
          </div>
          <div className="flex-1 overflow-y-auto pt-2">
            <NavList onNavigate={() => setOpen(false)} allowedModuleSlugs={allowedModuleSlugs} />
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
