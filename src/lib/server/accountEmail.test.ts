import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { accountIdOf } from "./accountEmail";
import { logIn } from "./loginAttempts";
import { hashPassword } from "./password";
import { bookReset, sendResetToAddress } from "./passwordReset";

const fake = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/db", () => ({ get prisma() { return fake.prisma; } }));
vi.mock("./email", async (original) => ({ ...(await original<object>()), sendEmail: async () => {} }));
import { POST as signup } from "@/app/api/signup/route";

const PASSWORD = "bon-secret";
const register = async (email: string) =>
  (await signup(new NextRequest("https://gym.test/api/signup", { method: "POST", body: JSON.stringify({ email, password: PASSWORD, acceptPrivacy: true }) }))).status;

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeEach(async () => {
  db = await createTestDb();
  fake.prisma = db.prisma;
  await db.prisma.user.create({ data: { id: "a", email: "Moi@t.fr", passwordHash: await hashPassword(PASSWORD) } });
});
afterEach(() => db.cleanup());

describe("an address in other capitals", () => {
  it("can't open a second account", async () => {
    for (const email of ["Moi@t.fr", "moi@t.fr", "MOI@T.FR"]) expect(await register(email)).toBe(409);
    expect(await db.prisma.user.count()).toBe(1);
    // "_" and "%" are plain characters, not wildcards.
    expect(await register("m_i@t.fr")).toBe(201);
  });

  it("signs in to the account, and gets its reset link at the address it signed up with", async () => {
    for (const email of ["Moi@t.fr", "moi@t.fr", "MOI@t.fr"]) {
      expect(await logIn(db.prisma, { email, password: PASSWORD }, "ip")).toMatchObject({ ok: true, user: { id: "a", email: "Moi@t.fr" } });
    }
    const sent: string[] = [];
    const booking = await bookReset(db.prisma, { email: "moi@t.fr", ipHash: null });
    await sendResetToAddress(db.prisma, "moi@t.fr", booking!, { send: async (mail) => void sent.push(mail.to) });
    expect(sent).toEqual(["Moi@t.fr"]);
  });

  it("keeps two older accounts apart: each by its exact address, neither by another", async () => {
    await db.prisma.user.create({ data: { id: "b", email: "moi@t.fr", passwordHash: "x" } });
    expect(await accountIdOf(db.prisma, "Moi@t.fr")).toBe("a");
    expect(await accountIdOf(db.prisma, "moi@t.fr")).toBe("b");
    expect(await accountIdOf(db.prisma, "MOI@t.fr")).toBeNull();
    expect(await accountIdOf(db.prisma, "autre@t.fr")).toBeNull();
  });
});
