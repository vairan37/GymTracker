import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ChangePasswordForm } from "@/components/account/ChangePasswordForm";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { prisma } from "@/lib/db";
import { requirePageUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Changer le mot de passe — GymTracker" };

export default async function PasswordPage() {
  const userId = await requirePageUserId();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) redirect("/login");

  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:mx-0 lg:flex lg:max-w-none lg:flex-col lg:gap-4 lg:p-0">
      <div className="hidden lg:block">
        <DesktopTopBar title="Changer le mot de passe" />
      </div>
      <div className="flex items-center gap-3 pt-4 lg:pt-0">
        <Link
          href="/settings"
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
        <h1 className="text-lg font-heading font-bold lg:hidden">Changer le mot de passe</h1>
      </div>
      <div className="mt-6 lg:mt-0 lg:max-w-md lg:rounded-[18px] lg:bg-panel lg:p-[18px]">
        <ChangePasswordForm email={user.email} />
      </div>
    </div>
  );
}
