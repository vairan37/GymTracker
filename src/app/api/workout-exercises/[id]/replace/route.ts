import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { recordTombstones } from "@/lib/server/tombstones";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";
import { pickSetPlan } from "@/lib/sets";

const replaceSchema = z.object({
  exerciseId: z.string().min(1),
  /**
   * "overwrite": the exercise is swapped in place and its sets are deleted.
   * "keep": the done sets stay on the original exercise, which now stops
   * there, and the new one is inserted right after with the remaining sets.
   */
  mode: z.enum(["overwrite", "keep"]),
  /** Sets done on the original (counted on the device, which may be ahead of the server). */
  doneSets: z.number().int().min(0).max(100).default(0),
});

/**
 * Swaps an exercise of a running session (machine taken, broken, injury…).
 * Only ever on a session: starting a template copies it first, so the
 * template itself is never touched, and a template is refused here.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const parsed = replaceSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const { exerciseId, mode, doneSets } = parsed.data;

  const current = await prisma.workoutExercise.findFirst({
    where: { id, workout: { userId } },
    include: { workout: { select: { isTemplate: true } } },
  });
  if (!current) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (current.workout.isTemplate) {
    return NextResponse.json({ error: "Une template ne se modifie pas depuis une séance." }, { status: 409 });
  }

  const exercise = await prisma.exercise.findFirst({ where: { id: exerciseId, ...visibleExercises(userId) } });
  if (!exercise) return NextResponse.json({ error: "exercise not found" }, { status: 404 });
  const alreadyIn = await prisma.workoutExercise.findFirst({
    where: { workoutId: current.workoutId, exerciseId },
    select: { id: true },
  });
  if (alreadyIn) {
    return NextResponse.json({ error: "Cet exercice est déjà dans la séance." }, { status: 409 });
  }

  if (mode === "overwrite" || doneSets === 0) {
    await prisma.$transaction(async (tx) => {
      const sets = await tx.setLog.findMany({ where: { workoutExerciseId: id }, select: { clientId: true } });
      await tx.setLog.deleteMany({ where: { workoutExerciseId: id } });
      await recordTombstones(tx, userId, "setLog", sets.map((s) => s.clientId));
      await tx.workoutExercise.update({ where: { id }, data: { exerciseId, lastSetAt: null } });
    });
    return NextResponse.json({ workoutExerciseId: id });
  }

  // Keep: the original stops at its done sets, the new one takes the rest.
  const remaining = Math.max(1, current.plannedSets - doneSets);
  const [, , created] = await prisma.$transaction([
    prisma.workoutExercise.updateMany({
      where: { workoutId: current.workoutId, order: { gt: current.order } },
      data: { order: { increment: 1 } },
    }),
    prisma.workoutExercise.update({ where: { id }, data: { plannedSets: doneSets } }),
    prisma.workoutExercise.create({
      data: {
        ...pickSetPlan(current),
        plannedSets: remaining,
        workoutId: current.workoutId,
        userId,
        exerciseId,
        order: current.order + 1,
      },
    }),
  ]);
  return NextResponse.json({ workoutExerciseId: created.id }, { status: 201 });
}
