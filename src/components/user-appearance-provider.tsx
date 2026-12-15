"use client";

import { useEffect, type ReactNode } from "react";
import { useTheme } from "next-themes";

import { ACCENT_PALETTES, type InterfacePreferences } from "@/lib/interface-preferences";

export function UserAppearanceProvider({
  preferences,
  children,
}: {
  preferences: InterfacePreferences;
  children: ReactNode;
}) {
  const { setTheme, resolvedTheme } = useTheme();

  useEffect(() => {
    setTheme(preferences.color_mode);
  }, [preferences.color_mode, setTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const palette = ACCENT_PALETTES[preferences.accent_color] ?? ACCENT_PALETTES.violet;
    root.style.setProperty("--primary", resolvedTheme === "dark" ? palette.primaryDark : palette.primary);
    root.style.setProperty("--ring", palette.primary);
    root.style.setProperty("--accent", palette.soft);
    root.style.setProperty("--sidebar-primary", palette.primaryDark);
    palette.charts.forEach((color, index) => root.style.setProperty(`--chart-${index + 1}`, color));

    if (preferences.sidebar_style === "light") {
      root.style.setProperty("--sidebar", "oklch(0.97 0.012 285)");
      root.style.setProperty("--sidebar-foreground", "oklch(0.22 0.04 285)");
      root.style.setProperty("--sidebar-muted", "oklch(0.48 0.035 285)");
      root.style.setProperty("--sidebar-border", "oklch(0.88 0.018 285)");
      root.style.setProperty("--sidebar-accent", "oklch(0.92 0.025 285)");
    } else {
      root.style.setProperty("--sidebar", preferences.sidebar_style === "accent" ? palette.sidebar : "oklch(0.2 0.06 290)");
      root.style.setProperty("--sidebar-foreground", "oklch(0.92 0.02 290)");
      root.style.setProperty("--sidebar-muted", "oklch(0.7 0.04 290)");
      root.style.setProperty("--sidebar-border", "oklch(1 0 0 / 9%)");
      root.style.setProperty("--sidebar-accent", "oklch(1 0 0 / 9%)");
    }

    root.dataset.dfStyle = preferences.interface_style;
    root.dataset.dfDensity = preferences.density;
  }, [preferences, resolvedTheme]);

  return <>{children}</>;
}
