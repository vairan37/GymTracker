import { describe, expect, it } from "vitest";
import { assertNever } from "./assertNever";

describe("assertNever", () => {
  it("throws with the unhandled value when reached at runtime", () => {
    expect(() => assertNever("mystery" as never)).toThrow('Unhandled case: "mystery"');
  });
});
