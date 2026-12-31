import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/account/ChangePasswordForm";
import { SettingsSubPage } from "@/components/account/settings/SettingsSubPage";
import { prisma } from "@/lib/db";
import { requirePageUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Changer le mot de passe — GymTracker" };

export default async function PasswordPage() {
  const userId = await requirePageUserId();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) redirect("/login");
  return (
    <SettingsSubPage title="Changer le mot de passe">
      <ChangePasswordForm email={user.email} />
    </SettingsSubPage>
  );
}
