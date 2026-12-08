import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma";
import { visibleExercises } from "@/lib/server/customExercises";
import { getUserSetLogs } from "@/lib/server/userSetLogs";
import { publicationStatus, type PublicationStatus } from "@/lib/server/marketplace";
import { MUSCLE_ZONES, type MuscleZone } from "@/lib/stats";
import { secondaryMusclesOf } from "@/lib/templates";
import { originOf, originSelect } from "@/lib/exerciseOrigin";
import {
  LIBRARY_PARAMS,
  practiceByExercise,
  splitPractised,
  zoneCounts,
  zoneOfExercise,
  type Practice,
} from "@/lib/exerciseLibrary";

/** « Autres » shows this many rows at most (the phone list stops at 100 too). */
export const OTHERS_LIMIT = 100;

export type LibraryItem = {
  id: string;
  name: string;
  target: string;
  equipment: string;
  image: string;
  isCustom: boolean;
  fromMarket: boolean;
  practice: Practice | null;
};

export type LibraryDetail = {
  id: string;
  name: string;
  target: string;
  equipment: string;
  bodyPart: string;
  zone: MuscleZone;
  gifUrl: string;
  secondaryMuscles: string[];
  steps: string[];
  attribution: string;
  ownerId: string | null;
  practice: Practice | null;
  /** The user's own custom exercise's marketplace state; null otherwise. */
  publication: PublicationStatus | null;
  /** Chosen in the URL (/exercises/[id]), not the list's first one. */
  explicit: boolean;
};

export type ExerciseLibrary = Awaited<ReturnType<typeof loadExerciseLibrary>>;

type Params = Record<string, string | string[] | undefined>;

function param(sp: Params, key: string): string {
  const v = sp[key];
  return typeof v === "string" ? v.trim() : "";
}

function isZone(v: string): v is MuscleZone {
  return MUSCLE_ZONES.some((z) => z.key === v);
}

/** Everything the desktop library shows, from the URL's filters (and the selected exercise, if any). */
export async function loadExerciseLibrary(userId: string | null, sp: Params, selectedId?: string) {
  const visible = visibleExercises(userId);
  const q = param(sp, "q");
  const equipment = param(sp, "equipment");
  const category = param(sp, "category");
  const target = param(sp, "target");
  const mine = param(sp, "source") === "mine" && userId != null;
  const zoneParam = param(sp, "zone");
  const zone = isZone(zoneParam) ? zoneParam : null;

  const where: Prisma.ExerciseWhereInput = {
    AND: [visible],
    ...(q ? { name: { contains: q } } : {}),
    ...(equipment ? { equipment } : {}),
    ...(category ? { category } : {}),
    ...(target ? { target } : {}),
    ...(mine ? { ownerId: userId } : {}),
  };

  const [matching, total, equipments, mineCount, user, templates, logs] = await Promise.all([
    prisma.exercise.findMany({
      where,
      orderBy: { name: "asc" },
      select: { id: true, name: true, target: true, bodyPart: true, equipment: true, image: true, ...originSelect },
    }),
    prisma.exercise.count({ where: visible }),
    prisma.exercise.findMany({ where: visible, distinct: ["equipment"], select: { equipment: true }, orderBy: { equipment: "asc" } }),
    userId ? prisma.exercise.count({ where: { ...visible, ownerId: userId } }) : Promise.resolve(0),
    userId ? prisma.user.findUnique({ where: { id: userId }, select: { units: true, bodyWeightKg: true } }) : null,
    userId
      ? prisma.workout.findMany({
          where: { userId, isTemplate: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
          select: { id: true, name: true },
        })
      : [],
    userId ? getUserSetLogs(userId) : [],
  ]);

  const practice = practiceByExercise(logs, user?.bodyWeightKg ?? null);
  // Zones are counted before the zone filter (facets), the list after it.
  const zones = zoneCounts(matching);
  const inZone = zone ? matching.filter((e) => zoneOfExercise(e) === zone) : matching;
  const items: LibraryItem[] = inZone.map((e) => ({
    id: e.id,
    name: e.name,
    target: e.target,
    equipment: e.equipment,
    image: e.image,
    ...originOf(e),
    practice: practice.get(e.id) ?? null,
  }));
  const { practised, others } = splitPractised(items, practice);

  const shownId = selectedId ?? practised[0]?.id ?? others[0]?.id ?? null;
  const detail = shownId ? await prisma.exercise.findFirst({ where: { id: shownId, ...visible } }) : null;
  const selected: LibraryDetail | null = detail && {
    id: detail.id,
    name: detail.name,
    target: detail.target,
    equipment: detail.equipment,
    bodyPart: detail.bodyPart,
    zone: zoneOfExercise(detail),
    gifUrl: detail.gifUrl,
    secondaryMuscles: secondaryMusclesOf(detail.secondaryMuscles),
    steps: Array.isArray(detail.instructionStepsFr)
      ? detail.instructionStepsFr.filter((s): s is string => typeof s === "string")
      : [],
    attribution: detail.attribution,
    ownerId: detail.ownerId,
    practice: practice.get(detail.id) ?? null,
    publication: userId && detail.ownerId === userId ? await publicationStatus(prisma, userId, detail.id) : null,
    explicit: selectedId != null,
  };

  const params: Record<string, string> = {};
  for (const key of LIBRARY_PARAMS) if (param(sp, key)) params[key] = param(sp, key);

  return {
    total,
    zones,
    zone,
    equipment,
    mine,
    equipments: equipments.map((e) => e.equipment),
    mineCount,
    practised,
    others: others.slice(0, OTHERS_LIMIT),
    othersTotal: others.length,
    selected,
    templates,
    unit: user?.units ?? "kg",
    params,
  };
}
