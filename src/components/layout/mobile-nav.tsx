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
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const primary = PRIMARY_SLUGS.map((slug) => getModuleBySlug(slug)).filter(
    (m): m is NonNullable<typeof m> => m !== undefined,
  );

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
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
              "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="size-5" aria-hidden="true" />
            {mod.shortLabel ?? mod.label}
          </Link>
        );
      })}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground transition-colors"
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
            <NavList onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
