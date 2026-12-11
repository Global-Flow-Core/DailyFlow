import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

type BrandProps = {
  className?: string;
  /** « inverse » : texte clair, pour les fonds bleu nuit. */
  tone?: "default" | "inverse";
};

export function Brand({ className, tone = "default" }: BrandProps) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2.5", className)}
      aria-label="DailyFlow, accueil"
    >
      <Image
        src="/dailyflow-logo.svg"
        alt="Logo DailyFlow"
        width={48}
        height={46}
        priority
        className="size-11 shrink-0 object-contain"
      />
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
