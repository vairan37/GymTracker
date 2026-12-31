"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lightbulb } from "lucide-react";
import { feedbackSlugFromPath } from "@/lib/feedback/constants";

/**
 * Pages where the suggestion link makes no sense.
 */
const HIDDEN = [/^\/(login|signup|verify-email|confirm-email|privacy|offline|feedback)\/?$/, /^\/admin(\/|$)/];
/**
 * Phone footer only: Profil has its own entry, and in a running session the
 * set composer covers the bottom of the page (its ⋯ menu has the link).
 */
const FOOTER_HIDDEN = [/^\/account\/?$/, /^\/workouts\/[^/]+\/active\/?$/];

export function isFeedbackLinkHidden(pathname: string): boolean {
  return HIDDEN.some((re) => re.test(pathname));
}

/**
 * "Suggérer une amélioration", opening /feedback with the current page
 * picked. `variant="side"` is the desktop side panel entry, `"footer"` the
 * small line under the page content on phones.
 */
export function FeedbackLink({ variant }: { variant: "side" | "footer" }) {
  const pathname = usePathname();
  if (isFeedbackLinkHidden(pathname)) return null;
  if (variant === "footer" && FOOTER_HIDDEN.some((re) => re.test(pathname))) return null;
  const href = `/feedback?page=${feedbackSlugFromPath(pathname)}`;

  if (variant === "side") {
    return (
      <Link
        href={href}
        title="Suggérer une amélioration"
        className="flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-xs text-muted transition-colors hover:text-foreground"
      >
        <Lightbulb className="h-4 w-4" aria-hidden />
        Suggérer une idée
      </Link>
    );
  }
  return (
    <div className="mt-6 flex justify-center pb-2 lg:hidden">
      <Link href={href} className="flex items-center gap-1.5 px-3 py-2 text-xs text-muted">
        <Lightbulb className="h-3.5 w-3.5" aria-hidden />
        Suggérer une amélioration
      </Link>
    </div>
  );
}
