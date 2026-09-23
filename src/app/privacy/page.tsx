import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrivacyPolicyContent, PRIVACY_LAST_UPDATED } from "@/components/legal/PrivacyPolicy";

export const metadata: Metadata = {
  title: "Politique de confidentialité — GymTracker",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link
          href="/settings"
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
        <h1 className="text-lg font-heading font-bold">Confidentialité</h1>
      </div>
      <p className="mt-2 text-xs text-muted">Dernière mise à jour : {PRIVACY_LAST_UPDATED}</p>
      <PrivacyPolicyContent />
    </div>
  );
}
