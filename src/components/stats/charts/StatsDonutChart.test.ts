import { describe, expect, it } from "vitest";
import { foldSlices } from "./StatsDonutChart";

const slice = (key: string, value: number) => ({ key, label: key, value });

describe("foldSlices", () => {
  it("keeps 5 categories and Autres apart, Autres last", () => {
    const folded = foldSlices([slice("a", 1), slice("autres", 2), slice("b", 5), slice("c", 4), slice("d", 3), slice("e", 6)]);
    expect(folded.map((s) => [s.key, s.value])).toEqual([
      ["e", 6],
      ["b", 5],
      ["c", 4],
      ["d", 3],
      ["a", 1],
      ["autres", 2],
    ]);
  });

  it("folds the overflow into the existing Autres, never a second one", () => {
    const folded = foldSlices([1, 2, 3, 4, 5, 6, 7].map((v) => slice(`s${v}`, v)).concat(slice("autres", 10)));
    expect(folded.filter((s) => s.key === "autres")).toEqual([{ key: "autres", label: "autres", value: 10 + 1 + 2 }]);
    expect(folded).toHaveLength(6);
  });

  it("keeps the given order for fixed categories, Autres still last", () => {
    const folded = foldSlices([slice("autres", 9), slice("a", 1), slice("b", 5), slice("c", 3)], true);
    expect(folded.map((s) => s.key)).toEqual(["a", "b", "c", "autres"]);
  });

  it("drops empty slices", () => {
    expect(foldSlices([slice("a", 0), slice("autres", 0), slice("b", 2)])).toEqual([slice("b", 2)]);
  });
});
