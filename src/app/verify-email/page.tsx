import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { VerifyEmailScreen } from "@/components/auth/VerifyEmailScreen";
import { prisma } from "@/lib/db";
import { ipHashOf } from "@/lib/server/emailLinks";
import { pendingEmailState } from "@/lib/server/emailVerification";

export const metadata: Metadata = { title: "Confirme ton e-mail — GymTracker" };

export default async function VerifyEmailPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  // Confirmed meanwhile: no redirect from here, the cookie the proxy reads
  // may still say otherwise. The screen renews it, then opens the app.
  const state = await pendingEmailState(prisma, session.user.id, ipHashOf(await headers()));
  return <VerifyEmailScreen {...state} />;
}
