import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { authConfig } from "./auth.config";

const authorized = (path: string, loggedIn: boolean, isAdmin = false) =>
  authConfig.callbacks.authorized({
    auth: loggedIn ? { user: { id: "u1", isAdmin }, expires: "2099-01-01" } : null,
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
