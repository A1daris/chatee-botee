import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The same key as `npm run dev`. On GitHub, it comes from a secret.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": fileURLToPath(
        import.meta.resolve("next/dist/compiled/server-only/empty.js"),
      ),
    },
  },
  test: {
    include: ["evals/**/*.eval.ts"],
    testTimeout: 30 * 60_000,
    // All the evals share one free quota, so they run one after another.
    fileParallelism: false,
  },
});
