import { NextResponse } from "next/server";
import type { ReviewFailure } from "@/lib/server/feedback";
import { assertNever } from "@/lib/assertNever";

/** The answer when a request cannot be accepted or rejected. */
export function reviewFailure(reason: ReviewFailure) {
  switch (reason) {
    case "not_found":
      return NextResponse.json({ error: "Demande introuvable." }, { status: 404 });
    case "already_reviewed":
      return NextResponse.json({ error: "Cette demande a déjà été traitée." }, { status: 409 });
    case "in_progress":
      return NextResponse.json({ error: "Envoi vers Notion déjà en cours." }, { status: 409 });
    default:
      return assertNever(reason);
  }
}
