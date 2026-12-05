import Link from "next/link";
import { Waves } from "lucide-react";

import { cn } from "@/lib/utils";

type BrandProps = {
  className?: string;
  /** « inverse » : texte clair, pour les fonds bleu nuit. */
  tone?: "default" | "inverse";
};

export function Brand({ className, tone = "default" }: BrandProps) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", className)} aria-label="DailyFlow, accueil">
      <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-[oklch(0.45_0.2_285)] text-white shadow-sm">
        <Waves className="size-4" aria-hidden="true" />
      </span>
      <span
        className={cn(
          "text-lg font-semibold tracking-tight",
          tone === "inverse" ? "text-white" : "text-foreground",
        )}
      >
        DailyFlow
      </span>
    </Link>
  );
}
