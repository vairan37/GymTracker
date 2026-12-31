import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { PASSWORD_MAX } from "@/lib/password";
import { notifyAccountDeleted } from "@/lib/server/accountEmails";
import { blobStore, deleteAccountFiles } from "@/lib/server/accountFiles";
import { deleteAccount, type DeleteAccountResult } from "@/lib/server/deleteAccount";
import { refusalResponse, refuse } from "@/lib/server/passwordResponses";
import { cancelMessage } from "@/lib/server/push";
import { requireUserId } from "@/lib/session";

const deleteSchema = z.object({ current: z.string().min(1).max(PASSWORD_MAX) });

/** Deletes the signed-in account for good, its password given again. */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return refuse(401, { error: "unauthorized" });
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, { error: "invalid", fields: { current: "Entre ton mot de passe actuel." } });

  let result: DeleteAccountResult;
  try {
    const version = (await auth())?.user.sessionVersion ?? 0;
    result = await deleteAccount(prisma, { userId, version }, parsed.data.current);
  } catch (err) {
    console.error("[account] deletion refused:", err instanceof Error ? err.name : "unknown");
    return refuse(503, { error: "unavailable" });
  }
  if (!result.ok) return refusalResponse(result);

  // The account is gone; what follows can fail without bringing it back.
  const { email, pushMessageIds } = result;
  after(async () => {
    const store = blobStore();
    await Promise.all([
      notifyAccountDeleted(email),
      ...pushMessageIds.map(cancelMessage),
      store &&
        deleteAccountFiles(prisma, userId, store).catch((err: unknown) => {
          console.error("[account] files not deleted, tried again by the daily run:", userId, err instanceof Error ? err.name : "unknown");
        }),
    ]);
  });
  return NextResponse.json({ ok: true });
}
