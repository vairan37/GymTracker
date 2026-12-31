import { NextResponse } from "next/server";
import type { changePendingEmail } from "./emailVerification";

/** The answer to « Renvoyer le lien » and « Modifier l'adresse ». */
export function sendResponse(result: Awaited<ReturnType<typeof changePendingEmail>>) {
  if (result.ok) return NextResponse.json({ retryIn: result.retryIn });
  switch (result.reason) {
    case "limited":
      return NextResponse.json(
        { error: "limited", retryIn: result.retryIn },
        { status: 429, headers: { "Retry-After": String(result.retryIn) } }
      );
    case "send-failed":
      return NextResponse.json({ error: "send-failed", retryIn: result.retryIn }, { status: 502 });
    case "taken":
    case "verified":
      return NextResponse.json({ error: result.reason }, { status: 409 });
  }
}
