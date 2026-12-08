import { DeskCard } from "@/components/desktop/DeskCard";
import { KpiCard } from "@/components/desktop/KpiCard";
import { UserAvatar } from "@/components/desktop/UserAvatar";
import { ActivityGrid } from "@/components/account/ActivityGrid";
import { spreadMonthLabels } from "@/lib/dates";

export type ProfileData = {
  name: string;
  initials: string;
  memberSince: string;
  sessions: number;
  weeklyGoal: number;
  bestStreak: number;
  currentStreak: number;
  activeWeeks: { active: number; total: number };
  contribDays: { key: string; title: string; bg: string }[];
  contribCount: number;
  weekLabels: { key: number; label: string }[];
  habits: { kicker: string; title: string; value: string }[];
};

/** Desktop profile: who, 4 key figures, the whole year of activity, the 3 habits. */
export function ProfileDesk({ data }: { data: ProfileData }) {
  const weeks = data.weekLabels.length;
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-accent font-heading text-lg font-extrabold text-accent-foreground">
          {data.initials}
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-heading text-[22px] font-bold">
            {data.name}
          </h1>
          <div className="text-[13px] text-muted">
            Membre depuis {data.memberSince}
          </div>
        </div>
        <div className="flex-1" />
        <UserAvatar />
      </header>

      <div className="grid grid-cols-4 gap-4">
        <KpiCard
          label="Séances"
          value={String(data.sessions)}
          detail="depuis le début"
        />
        <KpiCard
          label="Objectif"
          value={`${data.weeklyGoal} / sem`}
          detail="modifiable dans Réglages"
        />
        <KpiCard
          label="Meilleure série"
          value={`${data.bestStreak} sem`}
          detail={`série actuelle : ${data.currentStreak}`}
        />
        <KpiCard
          label="Semaines actives"
          value={`${data.activeWeeks.active} / ${data.activeWeeks.total}`}
          detail="depuis ton inscription"
        />
      </div>

      <DeskCard
        title="Activité"
        aside={`${data.contribCount} séances sur 12 mois`}
      >
        <div
          className="mt-3 grid gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
          aria-hidden
        >
          {spreadMonthLabels(data.weekLabels).map((w) => (
            <div
              key={w.key}
              className="overflow-visible whitespace-nowrap text-[10px] text-muted"
            >
              {w.label}
            </div>
          ))}
        </div>
        <div className="mt-1">
          <ActivityGrid days={data.contribDays} fill />
        </div>
        <div className="mt-3 flex items-center justify-end gap-1">
          <span className="text-[10px] text-muted">Moins</span>
          <div className="h-3 w-3 rounded-[3px] bg-neutral-200" />
          <div className="h-3 w-3 rounded-[3px] bg-accent-200" />
          <div className="h-3 w-3 rounded-[3px] bg-accent" />
          <div className="h-3 w-3 rounded-[3px] bg-accent-700" />
          <span className="text-[10px] text-muted">Plus</span>
        </div>
      </DeskCard>

      <div className="grid grid-cols-3 gap-4">
        {data.habits.map((h) => (
          <div
            key={h.kicker}
            className="flex flex-col gap-1 rounded-[18px] bg-accent-100 p-[18px] xl:flex-row xl:items-center xl:justify-between xl:gap-3"
          >
            <div className="min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wide text-accent-700">
                {h.kicker}
              </span>
              <div className="mt-0.5 truncate font-heading text-base font-bold">
                {h.title}
              </div>
            </div>
            <span className="shrink-0 font-heading text-lg font-extrabold text-accent">
              {h.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
