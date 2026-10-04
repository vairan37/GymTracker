import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "@libsql/client";

const MIGRATIONS_DIR = join(process.cwd(), "prisma/migrations");

/** Versioned migrations, oldest first — the same SQL that runs on Turso. */
export function migrationNames(): string[] {
  return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

export async function applyMigration(client: Client, name: string) {
  await client.executeMultiple(readFileSync(join(MIGRATIONS_DIR, name, "migration.sql"), "utf8"));
}

/** Applies every migration in order, stopping before `upTo` when given. */
export async function applyMigrations(client: Client, { upTo }: { upTo?: string } = {}) {
  const applied: string[] = [];
  for (const name of migrationNames()) {
    if (upTo && name >= upTo) break;
    await applyMigration(client, name);
    applied.push(name);
  }
  return applied;
}
