export const DEFAULT_INTERFACE_PREFERENCES = {
  color_mode: "system",
  accent_color: "violet",
  interface_style: "classic",
  density: "comfortable",
  sidebar_style: "midnight",
} as const;

export type InterfacePreferences = {
  color_mode: "light" | "dark" | "system";
  accent_color: "violet" | "blue" | "emerald" | "amber" | "rose" | "cyan";
  interface_style: "classic" | "soft" | "minimal";
  density: "comfortable" | "compact";
  sidebar_style: "midnight" | "light" | "accent";
};

export const ACCENT_PALETTES = {
  violet: { label: "Violet", primary: "oklch(0.55 0.23 292)", primaryDark: "oklch(0.72 0.19 292)", soft: "oklch(0.945 0.04 292)", sidebar: "oklch(0.2 0.06 290)" },
  blue: { label: "Bleu", primary: "oklch(0.55 0.19 250)", primaryDark: "oklch(0.72 0.15 250)", soft: "oklch(0.94 0.035 250)", sidebar: "oklch(0.19 0.055 250)" },
  emerald: { label: "Émeraude", primary: "oklch(0.55 0.16 160)", primaryDark: "oklch(0.72 0.14 160)", soft: "oklch(0.94 0.04 160)", sidebar: "oklch(0.19 0.05 165)" },
  amber: { label: "Ambre", primary: "oklch(0.62 0.17 75)", primaryDark: "oklch(0.78 0.15 80)", soft: "oklch(0.95 0.05 80)", sidebar: "oklch(0.22 0.055 75)" },
  rose: { label: "Rose", primary: "oklch(0.58 0.2 15)", primaryDark: "oklch(0.74 0.16 15)", soft: "oklch(0.95 0.04 15)", sidebar: "oklch(0.21 0.055 15)" },
  cyan: { label: "Turquoise", primary: "oklch(0.58 0.14 210)", primaryDark: "oklch(0.75 0.12 210)", soft: "oklch(0.94 0.04 210)", sidebar: "oklch(0.19 0.05 220)" },
} as const;
