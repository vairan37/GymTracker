/**
 * Prints a version's notes from src/lib/changelog.ts as Markdown, for the
 * GitHub release that release-it creates (see .release-it.json).
 *
 *   npx tsx scripts/release-notes.ts 1.1.0
 */
import { CHANGELOG } from "../src/lib/changelog";

const version = (process.argv[2] ?? "").replace(/^v/, "");
const entry = CHANGELOG.find((e) => e.version === version);
if (!entry) {
  console.error(`Pas d'entrée ${version} dans src/lib/changelog.ts`);
  process.exit(1);
}
console.log(entry.changes.map((c) => `- ${c}`).join("\n"));
