export const DEFAULT_INTERFACE_PREFERENCES = {
  color_mode: "system",
  accent_color: "violet",
  interface_style: "classic",
  density: "comfortable",
  sidebar_style: "midnight",
} as const;

export type InterfacePreferences = {
  color_mode: "light" | "dark" | "system";
  accent_color: "violet" | "blue" | "emerald" | "amber" | "rose" | "cyan" | "sunset" | "graphite";
  interface_style: "classic" | "soft" | "minimal";
  density: "comfortable" | "compact";
  sidebar_style: "midnight" | "light" | "accent";
};

export const ACCENT_PALETTES = {
  violet: { label: "Violet", primary: "oklch(0.55 0.23 292)", primaryDark: "oklch(0.72 0.19 292)", soft: "oklch(0.945 0.04 292)", sidebar: "oklch(0.2 0.06 290)", charts: ["oklch(0.60 0.21 292)", "oklch(0.72 0.14 220)", "oklch(0.66 0.16 330)", "oklch(0.72 0.13 165)", "oklch(0.78 0.15 80)"] },
  blue: { label: "Bleu", primary: "oklch(0.55 0.19 250)", primaryDark: "oklch(0.72 0.15 250)", soft: "oklch(0.94 0.035 250)", sidebar: "oklch(0.19 0.055 250)", charts: ["oklch(0.58 0.19 250)", "oklch(0.70 0.13 210)", "oklch(0.62 0.15 285)", "oklch(0.72 0.13 165)", "oklch(0.78 0.15 80)"] },
  emerald: { label: "Émeraude", primary: "oklch(0.55 0.16 160)", primaryDark: "oklch(0.72 0.14 160)", soft: "oklch(0.94 0.04 160)", sidebar: "oklch(0.19 0.05 165)", charts: ["oklch(0.58 0.16 160)", "oklch(0.70 0.13 190)", "oklch(0.65 0.15 135)", "oklch(0.68 0.14 250)", "oklch(0.78 0.15 80)"] },
  amber: { label: "Ambre", primary: "oklch(0.62 0.17 75)", primaryDark: "oklch(0.78 0.15 80)", soft: "oklch(0.95 0.05 80)", sidebar: "oklch(0.22 0.055 75)", charts: ["oklch(0.68 0.16 70)", "oklch(0.66 0.15 35)", "oklch(0.72 0.13 110)", "oklch(0.62 0.14 220)", "oklch(0.68 0.14 300)"] },
  rose: { label: "Rose", primary: "oklch(0.58 0.2 15)", primaryDark: "oklch(0.74 0.16 15)", soft: "oklch(0.95 0.04 15)", sidebar: "oklch(0.21 0.055 15)", charts: ["oklch(0.62 0.19 15)", "oklch(0.68 0.16 345)", "oklch(0.68 0.14 45)", "oklch(0.65 0.14 220)", "oklch(0.68 0.14 285)"] },
  cyan: { label: "Turquoise", primary: "oklch(0.58 0.14 210)", primaryDark: "oklch(0.75 0.12 210)", soft: "oklch(0.94 0.04 210)", sidebar: "oklch(0.19 0.05 220)", charts: ["oklch(0.62 0.14 210)", "oklch(0.68 0.13 180)", "oklch(0.65 0.15 245)", "oklch(0.72 0.14 130)", "oklch(0.78 0.15 80)"] },
  sunset: { label: "Soleil", primary: "oklch(0.62 0.19 45)", primaryDark: "oklch(0.78 0.16 55)", soft: "oklch(0.95 0.055 65)", sidebar: "oklch(0.22 0.06 35)", charts: ["oklch(0.66 0.19 45)", "oklch(0.72 0.16 75)", "oklch(0.62 0.16 20)", "oklch(0.66 0.14 200)", "oklch(0.68 0.14 300)"] },
  graphite: { label: "Graphite", primary: "oklch(0.43 0.035 260)", primaryDark: "oklch(0.78 0.025 260)", soft: "oklch(0.94 0.012 260)", sidebar: "oklch(0.17 0.025 260)", charts: ["oklch(0.48 0.035 260)", "oklch(0.65 0.035 230)", "oklch(0.58 0.045 290)", "oklch(0.70 0.06 160)", "oklch(0.76 0.08 80)"] },
} as const;
