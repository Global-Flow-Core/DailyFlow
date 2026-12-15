import { Brand } from "@/components/brand";
import { NavList } from "@/components/layout/nav-list";

/** Barre latérale bleu nuit (desktop). */
export function AppSidebar({ allowedModuleSlugs }: { allowedModuleSlugs: string[] }) {
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:flex md:h-screen">
      <div className="flex h-16 shrink-0 items-center px-6">
        <Brand tone="inverse" />
      </div>
      <div className="flex-1 overflow-y-auto pt-2">
        <NavList allowedModuleSlugs={allowedModuleSlugs} />
      </div>
      <p className="border-t border-sidebar-border px-6 py-4 text-xs text-sidebar-muted">
        Version de développement
      </p>
    </aside>
  );
}
