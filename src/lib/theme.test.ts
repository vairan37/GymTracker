import { describe, expect, it } from "vitest";
import { COLOR_PRESETS, buildThemeCss, ringVars, type SecondaryColor } from "./theme";

describe("ringVars", () => {
  it("orders all five chart colors, each once, for every preset", () => {
    for (const preset of Object.keys(COLOR_PRESETS) as SecondaryColor[]) {
      const slots = [...ringVars(preset).matchAll(/--ring-(\d):var\(--chart-(\d)\)/g)];
      expect(slots.map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5]);
      expect(new Set(slots.map((m) => m[2])).size).toBe(5);
    }
  });

  it("is part of the theme CSS in both modes", () => {
    const css = buildThemeCss("amber", "system");
    expect(css.match(/--ring-3:var\(--chart-5\)/g)).toHaveLength(2);
  });
});

describe("page and panel tones", () => {
  it("are set for a forced dark theme", () => {
    const css = buildThemeCss("amber", "dark");
    expect(css).toContain("--page:#0c090a");
    expect(css).toContain("--panel:#1a1517");
  });
  it("are set for a forced light theme", () => {
    const css = buildThemeCss("amber", "light");
    expect(css).toContain("--page:#f1ebe9");
    expect(css).toContain("--panel:#fdfaf9");
  });
});

describe("trend tones", () => {
  it("are green up and pink down for every preset and mode", () => {
    for (const color of Object.keys(COLOR_PRESETS) as SecondaryColor[]) {
      const light = buildThemeCss(color, "light");
      expect(light).toContain("--trend-up:#1baf7a");
      expect(light).toContain("--trend-down:#e87ba4");
      const dark = buildThemeCss(color, "dark");
      expect(dark).toContain("--trend-up:#199e70");
      expect(dark).toContain("--trend-down:#d55181");
    }
  });
});
