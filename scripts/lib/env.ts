import { config } from "dotenv";

/**
 * Loads env files the way `next dev` does for what scripts need: a variable
 * already set in the shell wins, then .env.development.local (the local dev
 * database), then .env. With no .env.development.local, this is plain .env.
 */
export function loadEnv() {
  config({ path: [".env.development.local", ".env"], quiet: true });
}

/** "file:./prisma/dev.db" as is, a remote URL reduced to its host, for logs. */
export function describeDatabaseUrl(url: string | undefined): string {
  if (!url) return "(DATABASE_URL non défini)";
  if (url.startsWith("file:")) return url;
  try {
    return new URL(url).host;
  } catch {
    return "(URL illisible)";
  }
}
