import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";

export function Topbar({ userEmail }: { userEmail?: string }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-8">
      <Brand className="md:hidden" />
      <div className="hidden min-w-0 items-center gap-2 md:flex">
        <Badge variant="outline">Espace sécurisé</Badge>
        {userEmail ? (
          <span className="max-w-[220px] truncate text-xs text-muted-foreground">
            {userEmail}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <ThemeToggle />
        <SignOutButton />
      </div>
    </header>
  );
}
