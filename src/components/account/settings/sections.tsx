"use client";

import Link from "next/link";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import {
  COLOR_PRESETS,
  type SecondaryColor,
  type ThemeMode,
} from "@/lib/theme";
import { Stepper } from "@/components/ui/Stepper";
import { CURRENT_VERSION } from "@/lib/changelog";
import { formatRestSetting } from "@/lib/restTimer";
import type { Prefs } from "../SettingsForm";
import { HEIGHT_MAX_CM, HEIGHT_MIN_CM } from "@/lib/accountPrefs";

/**
 * The settings' controls, shared by the phone list and the desktop cards so
 * both edit the same state. Markup moved as is from SettingsForm.
 */
type Props = { prefs: Prefs; patch: (data: Partial<Prefs>) => void };

export function UnitsControl({ prefs, patch }: Props) {
  return (
    <>
      <div className="flex gap-1 rounded-btn bg-surface p-1">
        {(["kg", "lb"] as const).map((u) => (
          <button
            key={u}
            onClick={() => patch({ units: u })}
            className={clsx(
              "flex-1 rounded-sm py-2 text-sm font-semibold",
              prefs.units === u
                ? "bg-accent text-accent-foreground"
                : "text-muted",
            )}
          >
            {u}
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">
        Les poids déjà saisis ne sont pas convertis.
      </p>
    </>
  );
}

export function StepControl({ prefs, patch }: Props) {
  return (
    <>
      <div className="mt-4 flex items-center justify-between">
        <div>
          <span className="text-sm font-semibold">Écart des boutons +/-</span>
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
    </>
  );
}

export function RestControl({ prefs, patch }: Props) {
  return (
    <>
      <div className="mt-4 flex items-center justify-between">
        <div>
          <span className="text-sm font-semibold">Temps de repos</span>
          <p className="mt-0.5 text-xs text-muted">
            0 pour désactiver
          </p>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <Stepper
            label="Repos"
            value={prefs.restSeconds}
            onChange={(v) => patch({ restSeconds: v })}
            step={15}
            integer
            min={0}
            max={600}
            unit="s"
          />
          <span className="text-xs text-muted tabular-nums">
            {formatRestSetting(prefs.restSeconds)}
          </span>
        </div>
      </div>
    </>
  );
}

export function AppearanceControls({ prefs, patch }: Props) {
  return (
    <>
      <span className="text-xs font-semibold text-muted">
        Couleur secondaire
      </span>
      <div className="mt-2 flex gap-3">
        {(Object.keys(COLOR_PRESETS) as SecondaryColor[]).map((k) => (
          <button
            key={k}
            aria-label={COLOR_PRESETS[k].name}
            onClick={() => patch({ secondaryColor: k })}
            className="h-8 w-8 rounded-full box-border"
            style={{
              background: COLOR_PRESETS[k][500],
              border:
                prefs.secondaryColor === k
                  ? "3px solid var(--foreground)"
                  : "3px solid transparent",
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
          ] satisfies { key: ThemeMode; label: string }[]
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => patch({ theme: t.key })}
            className={clsx(
              "flex-1 rounded-sm py-2 text-sm font-semibold",
              prefs.theme === t.key
                ? "bg-accent text-accent-foreground"
                : "text-muted",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
    </>
  );
}

export function GoalControl({ prefs, patch }: Props) {
  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Objectif hebdomadaire</span>
        <div className="flex items-center gap-3">
          <button
            aria-label="Diminuer"
            onClick={() =>
              patch({ weeklyGoal: Math.max(1, prefs.weeklyGoal - 1) })
            }
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface"
          >
            −
          </button>
          <span className="w-4 text-center font-bold">{prefs.weeklyGoal}</span>
          <button
            aria-label="Augmenter"
            onClick={() =>
              patch({ weeklyGoal: Math.min(7, prefs.weeklyGoal + 1) })
            }
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface"
          >
            +
          </button>
        </div>
      </div>
    </>
  );
}

export function BodyControl({ prefs, patch }: Props) {
  return (
    <>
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
            <span className="text-sm font-semibold">Poids</span>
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
    </>
  );
}

export function HeightControl({ prefs, patch }: Props) {
  if (prefs.heightCm == null) {
    return (
      <button
        onClick={() => patch({ heightCm: 175 })}
        className="w-full rounded-lg border border-dashed border-border py-3 text-sm text-muted active:bg-border"
      >
        + Renseigner ma taille
      </button>
    );
  }
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm font-semibold">Taille</span>
      <div className="flex items-center gap-2">
        <Stepper
          label="Taille"
          value={prefs.heightCm}
          onChange={(v) => patch({ heightCm: Math.round(v) })}
          step={1}
          integer
          min={HEIGHT_MIN_CM}
          max={HEIGHT_MAX_CM}
          unit="cm"
        />
        <button
          aria-label="Effacer la taille"
          onClick={() => patch({ heightCm: null })}
          className="text-xs text-muted underline"
        >
          Effacer
        </button>
      </div>
    </div>
  );
}

export function AccountLinks() {
  return (
    <>
      <Link
        href="/settings/password"
        className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 text-sm font-semibold active:bg-border"
      >
        Changer le mot de passe
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
      <Link
        href="/privacy"
        className="mt-2 flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 text-sm font-semibold active:bg-border"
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
          <span className="ml-2 text-xs font-normal text-muted">
            v{CURRENT_VERSION}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
    </>
  );
}

export function DeleteAccountLink() {
  return (
    <Link
      href="/settings/delete-account"
      className="mt-4 block w-full rounded-full py-3 text-center text-sm font-medium text-red-600 active:bg-border dark:text-red-400"
    >
      Supprimer mon compte
    </Link>
  );
}
