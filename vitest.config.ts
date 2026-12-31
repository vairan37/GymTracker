import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Not Paris on purpose (it is what Vercel runs): the stats count days and
    // weeks in Europe/Paris explicitly, so a test leaning on the machine's
    // zone fails here instead of passing by luck on a French laptop.
    env: { TZ: "UTC", AUTH_SECRET: "test-secret" },
  },
});
