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
  it("sorts everything by name, marketplace and own exercises included, ignoring case", () => {
    const lib = [ex("Squat bulgare", true), ex("barbell squat"), ex("sissy squat"), ex("Hack maison", true)];
    const market = [card("Pendulum squat"), card("Belt squat")];
    expect(names(mergePickerResults(lib, market, false))).toEqual([
      "barbell squat",
      "market:Belt squat",
      "Hack maison",
      "market:Pendulum squat",
      "sissy squat",
      "Squat bulgare",
    ]);
  });

  it("when the catalogue was cut, leaves out marketplace names past its last one", () => {
    const lib = [ex("ab roller"), ex("cable curl")];
    const market = [card("Belt squat"), card("Pendulum squat")];
    expect(names(mergePickerResults(lib, market, true))).toEqual(["ab roller", "market:Belt squat", "cable curl"]);
  });
});
