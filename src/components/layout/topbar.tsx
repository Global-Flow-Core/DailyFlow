import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";

export function Topbar() {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-8">
      <Brand className="md:hidden" />
      <div className="hidden md:block" />
      <div className="flex items-center gap-2">
        <Badge variant="outline">Version de développement</Badge>
        <ThemeToggle />
      </div>
    </header>
  );
}
