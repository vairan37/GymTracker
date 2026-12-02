import { describe, expect, it } from "vitest";
import { beadState } from "./sessionProgress";

describe("état des billes", () => {
  it("gris tant qu'aucune série n'est faite", () => {
    expect(beadState(0, 4)).toBe("todo");
    expect(beadState(0, 0)).toBe("todo");
  });

  it("commencé dès la première série", () => {
    expect(beadState(1, 4)).toBe("started");
    expect(beadState(3, 4)).toBe("started");
  });

  it("fini quand toutes les séries prévues sont faites, ou plus", () => {
    expect(beadState(4, 4)).toBe("done");
    expect(beadState(5, 4)).toBe("done");
  });
});
