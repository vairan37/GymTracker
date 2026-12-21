import { localDb, getMeta, type LocalExercise } from "./db";
import { matchesPickerFilters, type PickerFilters } from "@/lib/pickerFilters";
import type { CatalogExercise } from "@/lib/sync/protocol";
import type { ExerciseSummary } from "@/lib/types";

/**
 * The offline picker's catalogue: every exercise the user can pick, kept on
 * the device so a session can get an exercise added or changed without a
 * network. Fetched after a sync, at most once a day; the server search stays
 * the source online.
 */

export const CATALOG_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Fetches the catalogue when it is missing or a day old. Never throws: offline keeps the old copy. */
export async function refreshCatalog(now = Date.now()): Promise<void> {
  try {
    const fetchedAt = await getMeta("catalogFetchedAt");
    if (fetchedAt != null && now - fetchedAt < CATALOG_MAX_AGE_MS && (await localDb.catalog.count()) > 0) return;
    const res = await fetch("/api/exercises/catalog");
    if (!res.ok) return;
    const { exercises } = (await res.json()) as { exercises: CatalogExercise[] };
    await localDb.transaction("rw", [localDb.catalog, localDb.meta], async () => {
      await localDb.catalog.clear();
      await localDb.catalog.bulkPut(exercises);
      await localDb.meta.put({ key: "catalogFetchedAt", value: now });
    });
  } catch {
    // Offline or a bad answer: the copy on the device stays.
  }
}

/**
 * The user's own exercises changed (created, edited, deleted, added from the
 * marketplace): fetch the catalogue again now, not a day later, so the
 * offline picker has them.
 */
export async function invalidateCatalog(): Promise<void> {
  try {
    await localDb.meta.delete("catalogFetchedAt");
  } catch {
    // No IndexedDB: nothing kept, nothing to refresh.
  }
  void refreshCatalog();
}

/**
 * The picker's search on the device: part of the name, any case, under the
 * same filters as the server, sorted by name. Before the catalogue ever came,
 * the exercises already on the device (the user's sessions) still show.
 */
export async function searchLocalCatalog(q: string, f: PickerFilters, limit: number): Promise<ExerciseSummary[]> {
  const needle = q.trim().toLowerCase();
  const source: (LocalExercise & { isCustom?: boolean })[] =
    (await localDb.catalog.count()) > 0 ? await localDb.catalog.toArray() : await localDb.exercises.toArray();
  return source
    .filter((e) => (!needle || e.name.toLowerCase().includes(needle)) && matchesPickerFilters(e, f))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ id, name, category, bodyPart, equipment, target, image, secondaryMuscles, isCustom }) => ({
      id, name, category, bodyPart, equipment, target, image, secondaryMuscles, isCustom: isCustom ?? false,
    }));
}

/** One exercise's full row, for a session that now holds it. */
export async function catalogExerciseById(id: string): Promise<LocalExercise | undefined> {
  const row = (await localDb.catalog.get(id)) ?? (await localDb.exercises.get(id));
  if (!row) return undefined;
  const { id: rowId, name, category, bodyPart, equipment, target, secondaryMuscles, image, gifUrl } = row;
  return { id: rowId, name, category, bodyPart, equipment, target, secondaryMuscles, image, gifUrl };
}

/**
 * The row a session needs for an exercise picked in the picker: the
 * device's copy when it has one (it knows the GIF), else built from the
 * picker's summary (a just-created or marketplace exercise; the next sync
 * brings the rest).
 */
export async function exerciseRowFor(e: ExerciseSummary): Promise<LocalExercise> {
  const known = await catalogExerciseById(e.id);
  if (known) return known;
  const { id, name, category, bodyPart, equipment, target, image } = e;
  return { id, name, category, bodyPart, equipment, target, image, secondaryMuscles: e.secondaryMuscles ?? [], gifUrl: "" };
}
