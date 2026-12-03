"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useState, useTransition } from "react";
import { COLOR_PRESETS, type SecondaryColor, type ThemeMode } from "@/lib/theme";
import { LogoutButton } from "@/components/system/LogoutButton";
import { Stepper } from "@/components/ui/Stepper";
import { CURRENT_VERSION } from "@/lib/changelog";
import { formatRestSetting } from "@/lib/restTimer";
import { RestPushToggle } from "./RestPushToggle";

type Prefs = {
  units: string;
  weeklyGoal: number;
  secondaryColor: string;
  theme: string;
  bodyWeightKg: number | null;
  weightStepKg: number;
  restSeconds: number;
};

export function SettingsForm({ initial }: { initial: Prefs }) {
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

  return (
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
      <div className="flex gap-1 rounded-btn bg-surface p-1">
        {(["kg", "lb"] as const).map((u) => (
          <button
            key={u}
            onClick={() => patch({ units: u })}
            className={clsx(
              "flex-1 rounded-sm py-2 text-sm font-semibold",
              prefs.units === u ? "bg-accent text-accent-foreground" : "text-muted"
            )}
          >
            {u}
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">
        Change seulement l&apos;unité affichée — les poids déjà enregistrés ne sont pas convertis.
      </p>

      <div className="mt-4 flex items-center justify-between">
        <div>
          <span className="text-sm font-semibold">Écart des boutons +/-</span>
          <p className="mt-0.5 text-xs text-muted">Incrément utilisé pour ajuster le poids pendant une séance.</p>
        </div>
        <div className="flex items-center gap-2">
          <Stepper
            label="Écart"
            value={prefs.weightStepKg}
            onChange={(v) => patch({ weightStepKg: v })}
            step={0.25}
            min={0.25}
            max={25}
            unit="kg"
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div>
          <span className="text-sm font-semibold">Temps de repos</span>
          <p className="mt-0.5 text-xs text-muted">
            Chrono lancé après chaque série validée. 0 pour le désactiver.
          </p>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <Stepper
            label="Repos"
            value={prefs.restSeconds}
            onChange={(v) => patch({ restSeconds: v })}
            step={15}
            min={0}
            max={600}
            unit="s"
          />
          <span className="text-xs text-muted tabular-nums">{formatRestSetting(prefs.restSeconds)}</span>
        </div>
      </div>
      {prefs.restSeconds > 0 && <RestPushToggle />}

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Apparence</h2>
      <span className="text-xs font-semibold text-muted">Couleur secondaire</span>
      <div className="mt-2 flex gap-3">
        {(Object.keys(COLOR_PRESETS) as SecondaryColor[]).map((k) => (
          <button
            key={k}
            aria-label={COLOR_PRESETS[k].name}
            onClick={() => patch({ secondaryColor: k })}
            className="h-8 w-8 rounded-full box-border"
            style={{
              background: COLOR_PRESETS[k][500],
              border: prefs.secondaryColor === k ? "3px solid var(--foreground)" : "3px solid transparent",
            }}
          />
        ))}
      </div>

      <div className="mt-4 flex gap-1 rounded-btn bg-surface p-1">
        {(
          [
            { key: "light", label: "Clair" },
            { key: "dark", label: "Sombre" },
            { key: "system", label: "Système" },
          ] as { key: ThemeMode; label: string }[]
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => patch({ theme: t.key })}
            className={clsx(
              "flex-1 rounded-sm py-2 text-sm font-semibold",
              prefs.theme === t.key ? "bg-accent text-accent-foreground" : "text-muted"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Objectif</h2>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Objectif hebdomadaire</span>
        <div className="flex items-center gap-3">
          <button
            aria-label="Diminuer"
            onClick={() => patch({ weeklyGoal: Math.max(1, prefs.weeklyGoal - 1) })}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface"
          >
            −
          </button>
          <span className="w-4 text-center font-bold">{prefs.weeklyGoal}</span>
          <button
            aria-label="Augmenter"
            onClick={() => patch({ weeklyGoal: Math.min(7, prefs.weeklyGoal + 1) })}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface"
          >
            +
          </button>
        </div>
      </div>

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Corps</h2>
      {prefs.bodyWeightKg == null ? (
        <button
          onClick={() => patch({ bodyWeightKg: 70 })}
          className="w-full rounded-lg border border-dashed border-border py-3 text-sm text-muted active:bg-border"
        >
          + Renseigner mon poids
        </button>
      ) : (
        <div className="flex items-center justify-between">
          <div>
            <span className="text-sm font-semibold">Poids du corps</span>
            <p className="mt-0.5 text-xs text-muted">
              Utilisé comme base pour les exercices au poids du corps.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Stepper
              label="Poids"
              value={prefs.bodyWeightKg}
              onChange={(v) => patch({ bodyWeightKg: v })}
              step={0.5}
              min={20}
              max={300}
              unit="kg"
            />
            <button
              aria-label="Effacer le poids"
              onClick={() => patch({ bodyWeightKg: null })}
              className="text-xs text-muted underline"
            >
              Effacer
            </button>
          </div>
        </div>
      )}

      <div className="hr my-6 h-px bg-border" />

      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Compte</h2>
      <Link
        href="/privacy"
        className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 text-sm font-semibold active:bg-border"
      >
        Politique de confidentialité
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
      <Link
        href="/settings/changelog"
        className="mt-2 flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 text-sm font-semibold active:bg-border"
      >
        <span>
          Notes de mise à jour
          <span className="ml-2 text-xs font-normal text-muted">v{CURRENT_VERSION}</span>
        </span>
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
      <LogoutButton />
    </div>
  );
}
