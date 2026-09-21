import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";

const setLogSchema = z.object({
  clientId: z.string().min(1),
  workoutExerciseId: z.string().min(1),
  setNumber: z.number().int().min(1),
  reps: z.number().int().min(0).nullable(),
  weight: z.number().min(0).max(999).nullable(),
  rpe: z.number().min(0).max(10).nullable(),
  note: z.string().max(500).nullable(),
  createdAt: z.string().datetime(),
});

const syncSchema = z.object({
  setLogs: z.array(setLogSchema).max(200),
});

// Upserts on clientId, the UUID minted client-side before the network write
// ever happens — that's what makes replaying a queued write after a
// reconnect idempotent instead of creating duplicate sets.
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = syncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  // A workoutExerciseId not owned by this session (foreign account, or
  // removed from the workout) is silently skipped, same as any other
  // unresolvable row — the client keeps it queued rather than erroring.
  const workoutExerciseIds = [...new Set(parsed.data.setLogs.map((l) => l.workoutExerciseId))];
  const owned = await prisma.workoutExercise.findMany({
    where: { id: { in: workoutExerciseIds }, workout: { userId } },
    select: { id: true },
  });
  const ownedIds = new Set(owned.map((we) => we.id));

  const syncedClientIds: string[] = [];

  for (const log of parsed.data.setLogs) {
    if (!ownedIds.has(log.workoutExerciseId)) continue;
    try {
      await prisma.setLog.upsert({
        where: { clientId: log.clientId },
        create: {
          clientId: log.clientId,
          workoutExerciseId: log.workoutExerciseId,
          setNumber: log.setNumber,
          reps: log.reps,
          weight: log.weight,
          rpe: log.rpe,
          note: log.note,
          createdAt: new Date(log.createdAt),
        },
        update: {
          setNumber: log.setNumber,
          reps: log.reps,
          weight: log.weight,
          rpe: log.rpe,
          note: log.note,
        },
      });
      syncedClientIds.push(log.clientId);
    } catch {
      // workoutExerciseId may not exist (e.g. removed from workout) —
      // skip it, the client keeps it queued and won't crash the batch.
    }
  }

  return NextResponse.json({ syncedClientIds });
}
