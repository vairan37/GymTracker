import { describe, expect, it } from "vitest";
import { dayLabel } from "./dayLabel";

describe("dayLabel", () => {
  it("says Aujourd'hui and Demain for those days", () => {
    expect(dayLabel("2026-12-08", "2026-12-08")).toBe("Aujourd'hui");
    expect(dayLabel("2026-12-09", "2026-12-08")).toBe("Demain");
  });

  it("gives a short French date otherwise, across a month end too", () => {
    expect(dayLabel("2026-12-15", "2026-12-08")).toBe("mar. 15 déc.");
    expect(dayLabel("2027-01-01", "2026-12-31")).toBe("Demain");
    expect(dayLabel("2026-12-07", "2026-12-08")).toBe("lun. 7 déc.");
  });
});
