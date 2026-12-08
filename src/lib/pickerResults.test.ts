import { describe, expect, it } from "vitest";
import type { MarketplaceCard } from "@/lib/server/marketplace";
import type { ExerciseSummary } from "@/lib/types";
import { mergePickerResults } from "./pickerResults";

const ex = (name: string, isCustom = false): ExerciseSummary => ({
  id: name, name, category: "", bodyPart: "", equipment: "", target: "", image: "", isCustom,
});
const card = (name: string): MarketplaceCard => ({
  exerciseId: `m-${name}`, name, image: null, muscleGroup: "quadriceps", equipment: "machine",
  author: "coach", adds: 0, mine: false, added: false,
});
const names = (items: ReturnType<typeof mergePickerResults>) =>
  items.map((i) => (i.kind === "market" ? `market:${i.card.name}` : i.exercise.name));

describe("mergePickerResults", () => {
  it("puts own exercises first even without marketplace results", () => {
    const lib = [ex("barbell squat"), ex("pendulum maison", true), ex("sissy squat")];
    expect(names(mergePickerResults(lib, []))).toEqual(["pendulum maison", "barbell squat", "sissy squat"]);
  });

  it("lists own exercises, then marketplace ones, then the catalogue", () => {
    const lib = [ex("Squat bulgare", true), ex("barbell squat"), ex("sissy squat"), ex("Hack maison", true)];
    const market = [card("Pendulum squat"), card("Belt squat")];
    expect(names(mergePickerResults(lib, market))).toEqual([
      "Squat bulgare",
      "Hack maison",
      "market:Pendulum squat",
      "market:Belt squat",
      "barbell squat",
      "sissy squat",
    ]);
  });
});
