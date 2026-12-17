"use client";

import { useEffect } from "react";
import { clearActiveSession } from "@/lib/resumeSession";
import { stopRest } from "@/lib/restTimer";

/**
 * On the login and signup pages nobody is signed in: the session in progress
 * and the rest timer of whoever was (session expired, cookies cleared…) are
 * forgotten, so the next account never gets an island leading to them.
 */
export function ForgetRunningSession() {
  useEffect(() => {
    clearActiveSession();
    stopRest();
  }, []);
  return null;
}
