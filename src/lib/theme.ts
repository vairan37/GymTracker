export const COLOR_PRESETS = {
  rose: { name: "Rose", 500: "#ef4d80", 100: "#fce4ed", 200: "#f9c9db", 600: "#d63569", 700: "#b02857", d100: "#3a1f2a", d200: "#4a2636", dtext: "#f5a8c1" },
  steel: { name: "Bleu", 500: "#2f80ed", 100: "#e1ecfd", 200: "#c3d9fb", 600: "#1f66c9", 700: "#1a4f9e", d100: "#132436", d200: "#173049", dtext: "#9dc0f5" },
  sage: { name: "Vert", 500: "#22b573", 100: "#dcf5e9", 200: "#b9ecd3", 600: "#189a5f", 700: "#137a4c", d100: "#12271e", d200: "#153327", dtext: "#7fe0ac" },
  amber: { name: "Orange", 500: "#f2711f", 100: "#fde7d5", 200: "#fbceac", 600: "#d8590c", 700: "#b3480a", d100: "#3a2510", d200: "#4a2f13", dtext: "#f8b884" },
  violet: { name: "Violet", 500: "#8b5cf6", 100: "#ede4fd", 200: "#dac9fb", 600: "#7440e0", 700: "#5c30b3", d100: "#241c38", d200: "#2d2246", dtext: "#c4a8f9" },
} as const;

export type SecondaryColor = keyof typeof COLOR_PRESETS;
export type ThemeMode = "light" | "dark" | "system";

export const DARK_NEUTRALS = { bg: "#1c1719", text: "#f5eeee", n100: "#2a2325", n200: "#34292c", n300: "#453a3d", n600: "#b3a5a2", divider: "#3a2f32" };
export const LIGHT_NEUTRALS = { bg: "#fdfaf9", text: "#2b2024", n100: "#f7f3f2", n200: "#efe8e6", n300: "#e2d8d5", n600: "#8a7d79", divider: "#ece3e1" };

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
  const preset = isSecondaryColor(secondaryColor) ? COLOR_PRESETS[secondaryColor] : COLOR_PRESETS.rose;

  const lightVars = `--color-accent:${preset[500]};--color-accent-100:${preset[100]};--color-accent-200:${preset[200]};--color-accent-600:${preset[600]};--color-accent-700:${preset[700]};--color-bg:${LIGHT_NEUTRALS.bg};--color-text:${LIGHT_NEUTRALS.text};--color-neutral-100:${LIGHT_NEUTRALS.n100};--color-neutral-200:${LIGHT_NEUTRALS.n200};--color-neutral-300:${LIGHT_NEUTRALS.n300};--color-neutral-600:${LIGHT_NEUTRALS.n600};--color-divider:${LIGHT_NEUTRALS.divider};`;
  const darkVars = `--color-accent:${preset[500]};--color-accent-100:${preset.d100};--color-accent-200:${preset.d200};--color-accent-600:${preset[600]};--color-accent-700:${preset.dtext};--color-bg:${DARK_NEUTRALS.bg};--color-text:${DARK_NEUTRALS.text};--color-neutral-100:${DARK_NEUTRALS.n100};--color-neutral-200:${DARK_NEUTRALS.n200};--color-neutral-300:${DARK_NEUTRALS.n300};--color-neutral-600:${DARK_NEUTRALS.n600};--color-divider:${DARK_NEUTRALS.divider};`;

  if (theme === "dark") return `:root{${darkVars}}`;
  if (theme === "light") return `:root{${lightVars}}`;
  return `:root{${lightVars}}@media (prefers-color-scheme: dark){:root{${darkVars}}}`;
}
