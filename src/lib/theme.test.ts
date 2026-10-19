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
