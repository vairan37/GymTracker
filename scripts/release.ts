/**
 * Release: checks what release-it can't know about this app, then hands over
 * to it (tests, version bump, commit, tag, push, GitHub release).
 *
 *   npm run release -- minor            # patch | minor | major
 *   npm run release -- minor --dry-run  # shows everything, changes nothing
 *
 * Checked first:
 *  - the new version already has its notes in src/lib/changelog.ts (they feed
 *    the in-app "Nouveautés" popup and the GitHub release);
 *  - migrations added since the last tag have been applied to the production
 *    database (forgetting it breaks the app as soon as it deploys).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { CHANGELOG } from "../src/lib/changelog";

const INCREMENTS = ["patch", "minor", "major"] as const;
type Increment = (typeof INCREMENTS)[number];

const args = process.argv.slice(2);
const increment = args.find((a): a is Increment => (INCREMENTS as readonly string[]).includes(a));
const passthrough = args.filter((a) => a !== increment);
const dryRun = passthrough.includes("--dry-run");

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

function git(...a: string[]): string {
  return execFileSync("git", a, { encoding: "utf8" }).trim();
}

function bump(version: string, inc: Increment): string {
  const [major, minor, patch] = version.split(".").map(Number);
  if (inc === "major") return `${major + 1}.0.0`;
  if (inc === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

async function main() {
  if (!increment) fail("Précise le type de version : npm run release -- patch | minor | major");

  const current = JSON.parse(readFileSync("package.json", "utf8")).version as string;
  const next = bump(current, increment);
  console.log(`Version : ${current} → ${next}${dryRun ? "  (dry-run)" : ""}`);

  // 1. Notes de version
  const entry = CHANGELOG.find((e) => e.version === next);
  if (!entry) {
    fail(
      `Pas de notes pour ${next} dans src/lib/changelog.ts.\n` +
        `  Ajoute en tête de CHANGELOG :\n` +
        `  { version: "${next}", date: "${new Date().toISOString().slice(0, 10)}", changes: ["…"] },\n` +
        `  puis commite-la sur dev et fusionne dans main.`
    );
  }
  if (CHANGELOG[0].version !== next) fail(`L'entrée ${next} doit être la première de CHANGELOG.`);
  // Les notes s'accumulent : chaque version déjà publiée garde son entrée.
  const published = git("tag", "--list", "v*")
    .split("\n")
    .map((t) => t.replace(/^v/, ""))
    .filter(Boolean);
  const missing = published.filter((v) => !CHANGELOG.some((e) => e.version === v));
  if (missing.length > 0) {
    fail(
      `Notes manquantes dans src/lib/changelog.ts pour : ${missing.join(", ")}.\n` +
        `  Une nouvelle version s'ajoute en tête, sans remplacer les précédentes.`
    );
  }
  console.log(`Notes ${next} :\n${entry.changes.map((c) => `  - ${c}`).join("\n")}`);

  // 2. Migrations depuis le dernier tag
  // Highest version tag, reachable or not (tags sit on main's merge commits).
  const lastTag = git("tag", "--list", "v*", "--sort=-v:refname").split("\n")[0] ?? "";
  const added = lastTag
    ? git("diff", "--name-only", "--diff-filter=A", lastTag, "HEAD", "--", "prisma/migrations")
    : git("ls-files", "prisma/migrations");
  const migrations = [
    ...new Set(
      added
        .split("\n")
        .map((f) => f.split("/")[2])
        .filter((d) => d && d !== "migration_lock.toml")
    ),
  ];
  if (migrations.length > 0) {
    console.log(`\nMigrations depuis ${lastTag || "le début"} :\n${migrations.map((m) => `  - ${m}`).join("\n")}`);
    console.log(
      `  Prod : vercel env pull .env.production.local --environment=production\n` +
        `         npx tsx --env-file=.env.production.local scripts/migrate-remote.ts ${migrations.join(" ")} --yes\n` +
        `         rm .env.production.local`
    );
    if (!dryRun) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = (await rl.question("Appliquées à la base de prod ? (o/N) ")).trim().toLowerCase();
      rl.close();
      if (answer !== "o" && answer !== "oui") fail("Applique les migrations en prod, puis relance la release.");
    }
  } else {
    console.log(`\nAucune migration depuis ${lastTag || "le début"}.`);
  }

  // 3. release-it (token GitHub repris de `gh` s'il n'est pas déjà défini)
  const env = { ...process.env };
  if (!env.GITHUB_TOKEN) {
    try {
      env.GITHUB_TOKEN = execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
    } catch {
      fail("Pas de token GitHub : connecte-toi avec `gh auth login` (ou définis GITHUB_TOKEN).");
    }
  }
  console.log("");
  const res = spawnSync("npx", ["release-it", increment, ...passthrough], { stdio: "inherit", env });
  process.exit(res.status ?? 1);
}

main().catch((err) => fail(String(err?.message ?? err)));
