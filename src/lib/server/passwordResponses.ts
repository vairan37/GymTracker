import { NextResponse } from "next/server";
import type { FieldErrors } from "@/lib/password";
import type { PasswordRefusal } from "./password";

/** What the routes asking for the current password answer when they refuse. */
export type PasswordError = { error: string; fields?: FieldErrors; retryIn?: number };

export const refuse = (status: number, body: PasswordError, headers?: HeadersInit) =>
  NextResponse.json(body, { status, headers });

export function refusalResponse(result: PasswordRefusal) {
  switch (result.reason) {
    case "signed-out":
      return refuse(401, { error: "unauthorized" });
    case "wrong-password":
      return refuse(400, { error: "invalid", fields: { current: "Mot de passe actuel incorrect." } });
    case "limited":
      return refuse(429, { error: "limited", retryIn: result.retryIn }, { "Retry-After": String(result.retryIn) });
  }
}
