import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { passwordSchema } from "@/lib/password";
import { hashPassword } from "@/lib/server/password";
import { ipHashOf } from "@/lib/server/emailLinks";
import { isEmailTaken, sendVerification } from "@/lib/server/emailVerification";

const signupSchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  acceptPrivacy: z.literal(true),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { email, password } = parsed.data;

  if (await isEmailTaken(prisma, email)) {
    return NextResponse.json({ error: "Un compte existe déjà avec cet email." }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, passwordHash, emailVerified: false, privacyAcceptedAt: new Date() },
    select: { id: true, email: true },
  });

  // The account stands whether the email leaves or not: the waiting screen
  // tells, and sends another.
  await sendVerification(prisma, user.id, { ipHash: ipHashOf(request.headers) }).catch((err: unknown) => {
    console.error("[signup] verification failed:", err instanceof Error ? err.name : "unknown");
  });

  return NextResponse.json({ user }, { status: 201 });
}
