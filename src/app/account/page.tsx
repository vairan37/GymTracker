import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LogoutButton } from "@/components/system/LogoutButton";

export default async function AccountPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <h1 className="pt-4 text-xl font-semibold">Compte</h1>

      <div className="mt-5 rounded-lg border border-border bg-surface p-3">
        <p className="text-sm text-muted">Connecté en tant que</p>
        <p className="font-medium">{session.user.email}</p>
      </div>

      <LogoutButton />
    </div>
  );
}
