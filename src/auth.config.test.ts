import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { authConfig } from "./auth.config";

const authorized = (path: string, loggedIn: boolean, isAdmin = false, emailPending?: boolean) =>
  authConfig.callbacks.authorized({
    auth: loggedIn ? { user: { id: "u1", isAdmin, emailPending }, expires: "2099-01-01" } : null,
    request: new NextRequest(new URL(path, "https://gym.test")),
  });

describe("authorized", () => {
  it("answers an API call without a session with a 401, never a login redirect", async () => {
    const res = (await authorized("/api/sync", false)) as Response;
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("still sends pages without a session to the login page", () => {
    expect(authorized("/workouts", false)).toBe(false);
  });

  it("lets a signed-in user through", () => {
    expect(authorized("/api/sync", true)).toBe(true);
  });

  it("keeps an unconfirmed account on the waiting screen, pages and API alike", async () => {
    for (const path of ["/", "/workouts", "/settings", "/admin/demandes", "/verify-email/x"]) {
      const page = authorized(path, true, true, true) as Response;
      expect(new URL(page.headers.get("location")!).pathname, path).toBe("/verify-email");
    }
    for (const path of ["/api/sync", "/api/workouts", "/api/admin/feature-requests/x/accept"]) {
      const api = authorized(path, true, true, true) as Response;
      expect(api.status, path).toBe(403);
      expect(await api.json()).toEqual({ error: "email-unverified" });
    }
    expect(authorized("/verify-email", true, false, true)).toBe(true);
    expect(authorized("/api/email-verification/resend", true, false, true)).toBe(true);
  });

  it("marks only the sessions of unconfirmed accounts", () => {
    const jwt = (user: object) => authConfig.callbacks.jwt({ token: {}, user } as Parameters<typeof authConfig.callbacks.jwt>[0]);
    expect(jwt({ id: "u1", emailPending: true })).toEqual({ id: "u1", emailPending: true });
    expect(jwt({ id: "u1", emailPending: false })).toEqual({ id: "u1" });
  });

  it("hides the admin pages and routes from a non-admin behind a 404", async () => {
    const page = authorized("/admin/demandes", true) as Response;
    expect(page.headers.get("x-middleware-rewrite")).toContain("/_introuvable");
    const api = (await authorized("/api/admin/feature-requests/x/accept", true)) as Response;
    expect(api.status).toBe(404);
  });

  it("lets the admin reach them", () => {
    expect(authorized("/admin/demandes", true, true)).toBe(true);
    expect(authorized("/api/admin/feature-requests/x/accept", true, true)).toBe(true);
  });

  it("does not take /administration for an admin path", () => {
    expect(authorized("/administration", true)).toBe(true);
  });
});
