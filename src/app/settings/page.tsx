import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { SettingsForm } from "@/components/account/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      units: true,
      weeklyGoal: true,
      secondaryColor: true,
      theme: true,
      bodyWeightKg: true,
      heightCm: true,
      weightStepKg: true,
      restSeconds: true,
      displayName: true,
    },
  });
  if (!user) redirect("/login");

  const { displayName, ...prefs } = user;
  return <SettingsForm initial={prefs} displayName={displayName} />;
}
