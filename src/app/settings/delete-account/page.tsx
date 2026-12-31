import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DeleteAccountForm } from "@/components/account/DeleteAccountForm";
import { SettingsSubPage } from "@/components/account/settings/SettingsSubPage";
import { prisma } from "@/lib/db";
import { requirePageUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Supprimer mon compte — GymTracker" };

export default async function DeleteAccountPage() {
  const userId = await requirePageUserId();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) redirect("/login");
  return (
    <SettingsSubPage title="Supprimer mon compte">
      <DeleteAccountForm userId={userId} email={user.email} />
    </SettingsSubPage>
  );
}
