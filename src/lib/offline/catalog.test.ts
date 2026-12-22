import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localDb } from "./db";
import { catalogExerciseById, exerciseRowFor, invalidateCatalog, refreshCatalog, searchLocalCatalog, CATALOG_MAX_AGE_MS } from "./catalog";
import { NO_FILTERS } from "@/lib/pickerFilters";
import type { CatalogExercise } from "@/lib/sync/protocol";

function ex(id: string, name: string, extra: Partial<CatalogExercise> = {}): CatalogExercise {
  return {
    id, name, category: "chest", bodyPart: "chest", equipment: "barbell", target: "pectorals",
    secondaryMuscles: [], image: "", gifUrl: "", isCustom: false, ...extra,
  };
}
const rows = [
  ex("1", "Barbell Bench Press"),
  ex("2", "dumbbell curl", { bodyPart: "upper arms", target: "biceps", equipment: "dumbbell" }),
  ex("3", "Cable Pushdown", { bodyPart: "upper arms", target: "triceps", equipment: "cable" }),
];

function stubFetch(exercises: CatalogExercise[]) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ exercises }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(async () => {
  await localDb.open();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await localDb.delete();
});

describe("refreshCatalog", () => {
  it("fills the catalogue, then waits a day before asking again", async () => {
    const fetchMock = stubFetch(rows);
    const now = 1_800_000_000_000;
    await refreshCatalog(now);
    expect(await localDb.catalog.count()).toBe(3);
    await refreshCatalog(now + CATALOG_MAX_AGE_MS - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stubFetch([rows[0]]);
    await refreshCatalog(now + CATALOG_MAX_AGE_MS + 1);
    expect(await localDb.catalog.count()).toBe(1);
  });

  it("fetches again within the day once the user's own exercises changed", async () => {
    stubFetch(rows);
    await refreshCatalog(Date.now());
    const fetchMock = stubFetch([...rows, ex("4", "My Machine", { isCustom: true })]);
    await invalidateCatalog();
    await vi.waitFor(async () => expect(await localDb.catalog.count()).toBe(4));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the old catalogue when the request fails", async () => {
    stubFetch(rows);
    await refreshCatalog(1);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await expect(refreshCatalog(1 + CATALOG_MAX_AGE_MS + 1)).resolves.toBeUndefined();
    expect(await localDb.catalog.count()).toBe(3);
  });
});

describe("searchLocalCatalog", () => {
  beforeEach(async () => {
    await localDb.catalog.bulkPut(rows);
  });

  it("finds part of a name whatever the case, sorted by name", async () => {
    expect((await searchLocalCatalog("PUSH", NO_FILTERS, 50)).map((e) => e.id)).toEqual(["3"]);
    expect((await searchLocalCatalog("", NO_FILTERS, 50)).map((e) => e.name)).toEqual([
      "Barbell Bench Press", "Cable Pushdown", "dumbbell curl",
    ]);
  });

  it("applies the picker filters and the limit", async () => {
    expect((await searchLocalCatalog("", { zones: ["bras"], equipment: [] }, 50)).map((e) => e.id)).toEqual(["3", "2"]);
    expect(await searchLocalCatalog("", NO_FILTERS, 1)).toHaveLength(1);
  });

  it("falls back on the exercises already on the device when the catalogue never came", async () => {
    await localDb.catalog.clear();
    await localDb.exercises.put({
      id: "9", name: "Leg Press", category: "upper legs", bodyPart: "upper legs", equipment: "sled machine",
      target: "quads", secondaryMuscles: [], image: "", gifUrl: "",
    });
    expect((await searchLocalCatalog("leg", NO_FILTERS, 50)).map((e) => e.id)).toEqual(["9"]);
  });

  it("turns a picked exercise into the row a session needs, from the catalogue when it has it", async () => {
    await localDb.catalog.put(ex("2", "dumbbell curl", { gifUrl: "/media/videos/2.gif" }));
    expect((await exerciseRowFor({ ...ex("2", "dumbbell curl"), secondaryMuscles: undefined })).gifUrl).toBe("/media/videos/2.gif");
    const fresh = await exerciseRowFor({ id: "new", name: "Mine", category: "", bodyPart: "back", equipment: "other", target: "lats", image: "" });
    expect(fresh).toEqual({ id: "new", name: "Mine", category: "", bodyPart: "back", equipment: "other", target: "lats", image: "", secondaryMuscles: [], gifUrl: "" });
  });

  it("gives the full row of one exercise", async () => {
    expect((await catalogExerciseById("2"))?.name).toBe("dumbbell curl");
    expect(await catalogExerciseById("nope")).toBeUndefined();
  });
});
