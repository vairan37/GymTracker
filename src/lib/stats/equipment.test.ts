import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EQUIPMENT_GROUPS, equipmentGroupOf } from "./equipment";

const catalog = JSON.parse(readFileSync(new URL("../../../data/exercises.json", import.meta.url), "utf8")) as { equipment: string }[];

describe("EQUIPMENT_GROUPS", () => {
  it("maps every equipment of the catalog explicitly, each to one group", () => {
    const mapped = EQUIPMENT_GROUPS.flatMap((g) => g.equipments as readonly string[]);
    expect(new Set(mapped).size).toBe(mapped.length);
    const missing = [...new Set(catalog.map((e) => e.equipment))].filter((e) => !mapped.includes(e));
    expect(missing).toEqual([]);
  });

  it("has 5 categories plus Autres (one per chart color), Autres last", () => {
    expect(EQUIPMENT_GROUPS.map((g) => g.key)).toEqual(["barre", "halteres", "machine", "poulie", "poids-du-corps", "autres"]);
    expect(EQUIPMENT_GROUPS[EQUIPMENT_GROUPS.length - 1].key).toBe("autres");
  });

  it("folds equipment into its category, unknown values into Autres", () => {
    expect(equipmentGroupOf("dumbbell")).toBe("halteres");
    expect(equipmentGroupOf("EZ Barbell")).toBe("barre");
    expect(equipmentGroupOf("cable")).toBe("poulie");
    expect(equipmentGroupOf("leverage machine")).toBe("machine");
    expect(equipmentGroupOf("smith machine")).toBe("machine");
    expect(equipmentGroupOf("body weight")).toBe("poids-du-corps");
    expect(equipmentGroupOf("band")).toBe("autres");
    expect(equipmentGroupOf("hoverboard")).toBe("autres");
  });
});
