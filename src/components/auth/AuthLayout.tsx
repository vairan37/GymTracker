import Link from "next/link";
import clsx from "clsx";
import { ForgetRunningSession } from "./ForgetRunningSession";

const HEAT_LEVELS = ["bg-white/10", "bg-white/25", "bg-white/45", "bg-white/75"];

/** Desktop left panel: what the app is about, with a decorative preview (no one's real data). */
function AuthHero() {
  return (
    <div className="hidden flex-col justify-between gap-10 rounded-[24px] bg-accent p-10 text-accent-foreground lg:flex">
      <div className="flex items-center gap-2.5 font-heading text-base font-extrabold">
        <span aria-hidden className="flex h-[30px] w-[30px] items-center justify-center rounded-[9px] bg-white/20 text-sm">
          G
        </span>
        GymTracker
      </div>
      <div>
        <h2 className="max-w-md font-heading text-[36px] font-extrabold leading-tight">Suis tes séances, vois tes progrès.</h2>
        <p className="mt-4 max-w-md text-[15px] opacity-85">
          Prépare tes séances sur PC, remplis-les sur ton téléphone, même hors ligne.
        </p>
      </div>
      <div aria-hidden className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-3">
          {[
            ["Séances", "12"],
            ["Volume", "84 t"],
            ["Record", "+5 kg"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-white/15 p-4">
              <div className="text-xs opacity-80">{label}</div>
              <div className="mt-1 font-heading text-2xl font-extrabold">{value}</div>
            </div>
          ))}
        </div>
        {/* A fixed pattern, not data: the same on the server and in the browser. */}
        <div className="grid grid-flow-col grid-rows-7 gap-1 rounded-2xl bg-white/10 p-4">
          {Array.from({ length: 7 * 20 }, (_, i) => (
            <div key={i} className={clsx("aspect-square rounded-[3px]", HEAT_LEVELS[((i * 37) % 11) % 4])} />
          ))}
        </div>
      </div>
    </div>
  );
}

function AuthTabs({ mode }: { mode: "login" | "signup" }) {
  const tabs = [
    { mode: "login", label: "Connexion", href: "/login" },
    { mode: "signup", label: "Inscription", href: "/signup" },
  ] as const;
  return (
    <nav aria-label="Connexion ou inscription" className="mb-6 hidden gap-1 rounded-btn bg-surface p-1 lg:flex">
      {tabs.map((t) => (
        <Link
          key={t.mode}
          href={t.href}
          aria-current={t.mode === mode ? "page" : undefined}
          className={clsx(
            "flex-1 rounded-sm py-2 text-center text-sm font-semibold",
            t.mode === mode ? "bg-accent text-accent-foreground" : "text-muted"
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Login and signup: on a phone the page as it always was; from lg, a split
 * screen with the accent panel on the left and the form, under tabs, on the right.
 * Only lg: classes here, so the phone layout doesn't move.
 */
export function AuthLayout({ mode, children }: { mode: "login" | "signup"; children: React.ReactNode }) {
  return (
    <div className="lg:grid lg:min-h-[calc(100dvh-2rem)] lg:grid-cols-2 lg:gap-4 lg:p-4">
      <ForgetRunningSession />
      <AuthHero />
      <div className="lg:flex lg:items-center lg:justify-center lg:py-8">
        <div className="lg:w-full lg:max-w-sm">
          <AuthTabs mode={mode} />
          {children}
        </div>
      </div>
    </div>
  );
}
