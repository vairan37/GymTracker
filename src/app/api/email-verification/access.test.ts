import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma";
import { createTestDb } from "@/test/sqlite";

// The real routes over a real database; only the session cookie and the email are faked.
const fake = vi.hoisted(() => ({ prisma: null as unknown, session: null as unknown, mails: [] as { text: string }[] }));
vi.mock("@/lib/db", () => ({ get prisma() { return fake.prisma; } }));
vi.mock("@/auth", () => ({ auth: async () => fake.session }));
vi.mock("@/lib/server/email", async (original) => ({
  ...(await original<typeof import("@/lib/server/email")>()),
  sendEmail: async (mail: { text: string }) => void fake.mails.push(mail),
}));

import { POST as signup } from "@/app/api/signup/route";
import { POST as sync } from "@/app/api/sync/route";
import { GET as targets } from "@/app/api/exercises/targets/route";
import { POST as confirm } from "./confirm/route";
import { POST as resend } from "./resend/route";
import { checkToken } from "@/lib/server/sessionToken";
import { requirePageUserId } from "@/lib/session";

const post = (body: unknown) =>
  new NextRequest("https://gym.test/api", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": "1.2.3.4" } });
const pull = () => sync(post({ userId: null, since: null, ops: [] }));

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  db = await createTestDb();
  fake.prisma = db.prisma as PrismaClient;
});
afterAll(() => db.cleanup());

describe("a new account", () => {
  it("is blocked until its address is confirmed, then opens with the same session", async () => {
    const res = await signup(post({ email: "a@t.fr", password: "password123", acceptPrivacy: true }));
    expect(res.status).toBe(201);
    const { user } = (await res.json()) as { user: { id: string } };
    let token: NonNullable<Awaited<ReturnType<typeof checkToken>>> = { id: user.id, email: "a@t.fr", emailPending: true };
    const readSession = async () => {
      token = (await checkToken(token, (id) => db.prisma.user.findUnique({ where: { id } })))!;
      fake.session = { user: { id: token.id, emailPending: token.emailPending === true } };
    };

    await readSession();
    const blocked = await pull();
    expect([blocked.status, await blocked.json()]).toEqual([403, { error: "email-unverified" }]);
    expect((await targets()).status).toBe(401);
    await expect(requirePageUserId()).rejects.toMatchObject({ digest: expect.stringContaining("/verify-email") });
    // Signup sent the first one just now.
    const again = await resend(post({}));
    expect(again.status).toBe(429);
    expect(Number(again.headers.get("Retry-After"))).toBeGreaterThan(50);

    // From another device: no session.
    fake.session = null;
    const link = /#([\w-]+)/.exec(fake.mails[0].text)![1];
    expect(await (await confirm(post({ token: link }))).json()).toEqual({ result: "confirmed" });

    await readSession();
    expect((await pull()).status).toBe(200);
    expect((await targets()).status).toBe(200);
    expect(await requirePageUserId()).toBe(user.id);
    expect((await resend(post({}))).status).toBe(401);
  });

  it("doesn't touch a session from before the check", async () => {
    await db.prisma.user.create({ data: { id: "old", email: "old@t.fr", passwordHash: "x" } });
    fake.session = { user: { id: "old" } };
    expect((await pull()).status).toBe(200);
    expect(await requirePageUserId()).toBe("old");
  });

  it("answers an unreadable confirmation as an invalid link", async () => {
    const res = await confirm(post(null));
    expect([res.status, await res.json()]).toEqual([410, { result: "invalid" }]);
  });
});

describe("every page and route", () => {
  const files = (name: string) =>
    readdirSync("src/app", { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(name))
      .map((f) => [f, readFileSync(join("src/app", f), "utf8")] as const);

  it("checks the access itself, but the public ones", () => {
    const open = ["login", "signup", "privacy", "offline", "confirm-email", "verify-email", "forgot-password", "reset-password"].map((p) => `${p}/page.tsx`);
    const pages = files("page.tsx").filter(([f, code]) => !/await require(PageUserId|Admin)\(/.test(code) && !open.includes(f));
    expect(pages.map(([f]) => f)).toEqual([]);

    const publicRoutes = ["api/signup/route.ts", "api/auth/[...nextauth]/route.ts", "api/push/fire/route.ts", "api/account/deleted/route.ts", "api/cron/deleted-accounts/route.ts", "api/email-verification/confirm/route.ts", ...["request", "check", "confirm"].map((r) => `api/password-reset/${r}/route.ts`)];
    const routes = files("route.ts").filter(([f, code]) => !/require(PendingUserId|UserId|Admin)\(/.test(code) && !publicRoutes.includes(f));
    expect(routes.map(([f]) => f)).toEqual([]);

    // Each id read is followed by a refusal when there is none.
    const count = (code: string, re: RegExp) => code.match(re)?.length ?? 0;
    const unchecked = files("route.ts").filter(([, code]) => count(code, /const userId = await require(Pending)?UserId\(\)/g) !== count(code, /if \(!userId\)/g));
    expect(unchecked.map(([f]) => f)).toEqual([]);
  });
});
