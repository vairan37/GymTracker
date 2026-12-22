import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { isAdminEmail, isAdminEmailVariant } from "@/lib/admin";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
  acceptPrivacy: z.literal(true),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { email, password } = parsed.data;

  // Emails are unique case-sensitively only: without this, "Admin@x.com"
  // could sign up next to the admin's "admin@x.com". The exact address goes
  // through the usual uniqueness check.
  const adminLookalike = isAdminEmailVariant(email) && !isAdminEmail(email);
  const existing = adminLookalike || (await prisma.user.findUnique({ where: { email } }));
  if (existing) {
    return NextResponse.json({ error: "Un compte existe déjà avec cet email." }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, passwordHash, privacyAcceptedAt: new Date() },
    select: { id: true, email: true },
  });

  return NextResponse.json({ user }, { status: 201 });
}
