"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useState, useTransition } from "react";
import { LogoutButton } from "@/components/system/LogoutButton";
import { RestPushToggle } from "./RestPushToggle";
import { DisplayNameField } from "./DisplayNameField";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import {
  AccountLinks,
  AppearanceControls,
  BodyControl,
  GoalControl,
  RestControl,
  StepControl,
  UnitsControl,
} from "./settings/sections";

export type Prefs = {
  units: string;
  weeklyGoal: number;
  secondaryColor: string;
  theme: string;
  bodyWeightKg: number | null;
  weightStepKg: number;
  restSeconds: number;
};

export function SettingsForm({ initial, displayName }: { initial: Prefs; displayName: string | null }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState(initial);
  const [, startTransition] = useTransition();

  function patch(data: Partial<Prefs>) {
    setPrefs((p) => ({ ...p, ...data }));
    startTransition(async () => {
      await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      router.refresh();
    });
  }

  const controls = { prefs, patch };

  return (
    <>
    {/* Desktop: every section as a full-width card, all visible at once (no table of contents). */}
    <div className="hidden flex-col gap-4 lg:flex">
      <DesktopTopBar title="Réglages" subtitle="Enregistrés automatiquement" />
      <div className="grid grid-cols-2 gap-4">
        <DeskCard title="Unités">
          <div className="mt-3">
            <UnitsControl {...controls} />
          </div>
        </DeskCard>
        <DeskCard title="Notifications">
          {prefs.restSeconds > 0 ? (
            <RestPushToggle />
          ) : (
            <p className="mt-3 text-sm text-muted">Active d&apos;abord un temps de repos.</p>
          )}
        </DeskCard>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <DeskCard title="Séance">
          <StepControl {...controls} />
          <RestControl {...controls} />
        </DeskCard>
        <DeskCard title="Apparence">
          <div className="mt-3">
            <AppearanceControls {...controls} />
          </div>
        </DeskCard>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <DeskCard title="Objectif et corps">
          <div className="mt-3 flex flex-col gap-4">
            <GoalControl {...controls} />
            <BodyControl {...controls} />
          </div>
        </DeskCard>
        <DeskCard title="Compte">
          <div className="mt-3">
            <div className="mb-3">
              <DisplayNameField initial={displayName} />
            </div>
            <AccountLinks />
            <LogoutButton />
          </div>
        </DeskCard>
      </div>
    </div>
    <div className="lg:hidden">
    <div className="mx-auto max-w-lg px-4 lg:max-w-2xl pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link
          href="/account"
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
        <h1 className="text-lg font-heading font-bold">Paramètres</h1>
      </div>

      <h2 className="mt-6 mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">
        Unités de poids
      </h2>
      <UnitsControl prefs={prefs} patch={patch} />

      <StepControl prefs={prefs} patch={patch} />

      <RestControl prefs={prefs} patch={patch} />
      {prefs.restSeconds > 0 && <RestPushToggle />}

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Apparence</h2>
      <AppearanceControls prefs={prefs} patch={patch} />

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Objectif</h2>
      <GoalControl prefs={prefs} patch={patch} />

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Corps</h2>
      <BodyControl prefs={prefs} patch={patch} />

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Compte</h2>
      <div className="mb-3">
        <DisplayNameField initial={displayName} />
      </div>
      <AccountLinks />
      <LogoutButton />
    </div>
    </div>
    </>
  );
}
