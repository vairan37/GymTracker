import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The old "Progrès" pages became /stats: keep bookmarks and installed-PWA
  // links working. Exercise ids are the same on both sides.
  async redirects() {
    return [
      { source: "/history", destination: "/stats", permanent: true },
      { source: "/history/:exerciseId", destination: "/stats/exercices/:exerciseId", permanent: true },
    ];
  },
  // Prisma's engine-resolution code does a dynamic fs.existsSync() call that
  // Next can't statically analyze, so it falls back to tracing the entire
  // project (137MB of public/media images, prisma/dev.db, migrations, docs,
  // .env, package-lock.json, ...) into every serverless function. Trim the
  // trace back down to what routes actually read at runtime.
  outputFileTracingExcludes: {
    "/*": [
      "./public/media/**/*",
      "./data/**/*",
      "./prisma/migrations/**/*",
      "./prisma/dev.db",
      "./prisma/dev.db-journal",
      "./.dev-mails/**/*",
      "./*.md",
      "./package-lock.json",
      "./.env",
      "./.env.local",
    ],
  },
};

export default nextConfig;
