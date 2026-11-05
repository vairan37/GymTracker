/**
 * Applies the named versioned migrations to the database in DATABASE_URL
 * (with DATABASE_AUTH_TOKEN for Turso), each one in a transaction: all or
 * nothing. A migration whose objects already exist is reported as already
 * applied and skipped, so running it twice is safe.
 *
 *   npx tsx --env-file=.env.preview.local scripts/migrate-remote.ts <migration>...
 *
 * Without --yes it only shows the target database and the migrations.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { migrationNames } from "./lib/migrations";

const args = process.argv.slice(2);
const confirmed = args.includes("--yes");
const names = args.filter((a) => a !== "--yes");

const url = process.env.DATABASE_URL ?? "";
if (!url) throw new Error("DATABASE_URL manquant (passe --env-file=…).");
const known = migrationNames();
const unknown = names.filter((n) => !known.includes(n));
if (names.length === 0 || unknown.length > 0) {
  throw new Error(`Migrations inconnues : ${unknown.join(", ") || "(aucune donnée)"}. Disponibles :\n${known.join("\n")}`);
}

const host = url.split("?")[0];
console.log(`Base cible : ${host}`);
console.log(`Migrations : ${names.join(", ")}`);
if (confirmed) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  console.log("Rien n'a été appliqué. Relance avec --yes pour appliquer.");
}

function statements(sql: string) {
  return sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function main() {
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });

  for (const name of names) {
    const sql = readFileSync(join(process.cwd(), "prisma/migrations", name, "migration.sql"), "utf8");
    try {
      await client.batch(statements(sql), "write");
      console.log(`✓ ${name} appliquée`);
    } catch (err) {
      const message = String((err as Error).message ?? err);
      if (/duplicate column name|already exists/i.test(message)) {
        console.log(`= ${name} déjà appliquée (rien changé)`);
      } else {
        console.error(`✗ ${name} a échoué, rien n'a été changé pour elle : ${message}`);
        process.exit(1);
      }
    }
  }

  const columns = (await client.execute(`PRAGMA table_info("Exercise")`)).rows.map((r) => String(r.name));
  const custom = await client.execute(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'CustomExercise'`);
  console.log(
    `Vérification : Exercise.ownerId ${columns.includes("ownerId") ? "✓" : "✗"}, Exercise.deletedAt ${
      columns.includes("deletedAt") ? "✓" : "✗"
    }, table CustomExercise ${custom.rows.length ? "✓" : "✗"}`
  );
  client.close();
}
