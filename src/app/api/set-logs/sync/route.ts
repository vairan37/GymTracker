import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const setLogSchema = z.object({
  clientId: z.string().min(1),
  workoutExerciseId: z.string().min(1),
  setNumber: z.number().int().min(1),
  reps: z.number().int().min(0).nullable(),
  weight: z.number().min(0).nullable(),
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
  const body = await request.json();
  const parsed = syncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const syncedClientIds: string[] = [];

  for (const log of parsed.data.setLogs) {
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
