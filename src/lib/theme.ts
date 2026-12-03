export const COLOR_PRESETS = {
  rose: { name: "Rose", 500: "#ef4d80", 100: "#fce4ed", 200: "#f9c9db", 600: "#d63569", 700: "#b02857", d100: "#3a1f2a", d200: "#4a2636", dtext: "#f5a8c1" },
  steel: { name: "Bleu", 500: "#2f80ed", 100: "#e1ecfd", 200: "#c3d9fb", 600: "#1f66c9", 700: "#1a4f9e", d100: "#132436", d200: "#173049", dtext: "#9dc0f5" },
  sage: { name: "Vert", 500: "#22b573", 100: "#dcf5e9", 200: "#b9ecd3", 600: "#189a5f", 700: "#137a4c", d100: "#12271e", d200: "#153327", dtext: "#7fe0ac" },
  amber: { name: "Orange", 500: "#f2711f", 100: "#fde7d5", 200: "#fbceac", 600: "#d8590c", 700: "#b3480a", d100: "#3a2510", d200: "#4a2f13", dtext: "#f8b884" },
  violet: { name: "Violet", 500: "#8b5cf6", 100: "#ede4fd", 200: "#dac9fb", 600: "#7440e0", 700: "#5c30b3", d100: "#241c38", d200: "#2d2246", dtext: "#c4a8f9" },
} as const;

export type SecondaryColor = keyof typeof COLOR_PRESETS;
export type ThemeMode = "light" | "dark" | "system";

export const DARK_NEUTRALS = { bg: "#141012", text: "#f5eeee", n100: "#2a2325", n200: "#34292c", n300: "#453a3d", n600: "#b3a5a2", divider: "#3a2f32", page: "#0c090a", panel: "#1a1517" };
export const LIGHT_NEUTRALS = { bg: "#fdfaf9", text: "#2b2024", n100: "#f7f3f2", n200: "#efe8e6", n300: "#e2d8d5", n600: "#8a7d79", divider: "#ece3e1", page: "#f1ebe9", panel: "#fdfaf9" };

/**
 * Chart series colors (--chart-1…5), per accent preset and mode. Slot 1 is
 * the accent's hue so single-series charts match the app; the other slots
 * follow a fixed order. Each order was checked for color-blind separation
 * against the app's light and dark backgrounds — reorder only after
 * re-validating.
 */
const CHART_HUES = {
  blue: { light: "#2a78d6", dark: "#3987e5" },
  orange: { light: "#eb6834", dark: "#d95926" },
  aqua: { light: "#1baf7a", dark: "#199e70" },
  yellow: { light: "#eda100", dark: "#c98500" },
  magenta: { light: "#e87ba4", dark: "#d55181" },
  violet: { light: "#6250d6", dark: "#9085e9" },
} as const;

type ChartHue = keyof typeof CHART_HUES;

const CHART_ORDERS: Record<SecondaryColor, ChartHue[]> = {
  amber: ["orange", "blue", "aqua", "yellow", "magenta"],
  steel: ["blue", "orange", "aqua", "yellow", "magenta"],
  sage: ["aqua", "orange", "blue", "yellow", "magenta"],
  rose: ["magenta", "blue", "orange", "aqua", "yellow"],
  violet: ["violet", "orange", "blue", "aqua", "yellow"],
};

export function chartVars(secondaryColor: SecondaryColor, mode: "light" | "dark"): string {
  return CHART_ORDERS[secondaryColor].map((hue, i) => `--chart-${i + 1}:${CHART_HUES[hue][mode]};`).join("");
}

/**
 * The same five colors ordered for a closed ring (donut): each slot sits
 * between two others, the last next to the first, so the order differs
 * from the chart slots'. Each order was checked so every neighbor pair,
 * the wrap-around included, stays distinct in both modes.
 */
const RING_ORDERS: Record<SecondaryColor, number[]> = {
  amber: [1, 2, 5, 4, 3],
  steel: [1, 2, 3, 4, 5],
  sage: [1, 2, 3, 5, 4],
  rose: [1, 2, 3, 4, 5],
  violet: [1, 2, 3, 4, 5],
};

export function ringVars(secondaryColor: SecondaryColor): string {
  return RING_ORDERS[secondaryColor].map((slot, i) => `--ring-${i + 1}:var(--chart-${slot});`).join("");
}

export function isSecondaryColor(v: string): v is SecondaryColor {
  return v in COLOR_PRESETS;
}

/**
 * Builds the inline CSS custom-property overrides for a user's theme
 * preference. `theme: "system"` can't be resolved server-side, so it emits
 * both a light-default and a prefers-color-scheme:dark override — same
 * approach globals.css already uses for the unauthenticated default.
 */
export function buildThemeCss(secondaryColor: string, theme: string): string {
  const presetKey: SecondaryColor = isSecondaryColor(secondaryColor) ? secondaryColor : "amber";
  const preset = COLOR_PRESETS[presetKey];

  const lightVars = `--accent:${preset[500]};--accent-100:${preset[100]};--accent-200:${preset[200]};--accent-600:${preset[600]};--accent-700:${preset[700]};--background:${LIGHT_NEUTRALS.bg};--foreground:${LIGHT_NEUTRALS.text};--surface:${LIGHT_NEUTRALS.n100};--neutral-200:${LIGHT_NEUTRALS.n200};--neutral-300:${LIGHT_NEUTRALS.n300};--muted:${LIGHT_NEUTRALS.n600};--border:${LIGHT_NEUTRALS.divider};--page:${LIGHT_NEUTRALS.page};--panel:${LIGHT_NEUTRALS.panel};${chartVars(presetKey, "light")}--trend-up:${CHART_HUES.aqua.light};--trend-down:${CHART_HUES.magenta.light};${ringVars(presetKey)}`;
  const darkVars = `--accent:${preset[500]};--accent-100:${preset.d100};--accent-200:${preset.d200};--accent-600:${preset[600]};--accent-700:${preset.dtext};--background:${DARK_NEUTRALS.bg};--foreground:${DARK_NEUTRALS.text};--surface:${DARK_NEUTRALS.n100};--neutral-200:${DARK_NEUTRALS.n200};--neutral-300:${DARK_NEUTRALS.n300};--muted:${DARK_NEUTRALS.n600};--border:${DARK_NEUTRALS.divider};--page:${DARK_NEUTRALS.page};--panel:${DARK_NEUTRALS.panel};${chartVars(presetKey, "dark")}--trend-up:${CHART_HUES.aqua.dark};--trend-down:${CHART_HUES.magenta.dark};${ringVars(presetKey)}`;

  if (theme === "dark") return `:root{${darkVars}}`;
  if (theme === "light") return `:root{${lightVars}}`;
  return `:root{${lightVars}}@media (prefers-color-scheme: dark){:root{${darkVars}}}`;
}
