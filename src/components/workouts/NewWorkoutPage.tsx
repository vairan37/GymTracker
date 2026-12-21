"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { NewWorkoutSheet } from "./NewWorkoutSheet";

const noop = () => () => {};

/**
 * Phone /workouts/new (a direct link): the sheet already open; closing it
 * goes to Séances. The sheet is portalled out of the page's phone-only
 * block, so it opens only once hydrated and never on a desktop window.
 */
export function NewWorkoutPage() {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  return <NewWorkoutSheet open={hydrated && !isDesktop} onOpenChange={(open) => !open && router.replace("/workouts")} />;
}
