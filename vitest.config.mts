import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Reads the "@/*" alias from tsconfig.json.
    tsconfigPaths: true,
    // Next.js provides "server-only" itself. Tests use its empty server version.
    alias: {
      "server-only": fileURLToPath(
        import.meta.resolve("next/dist/compiled/server-only/empty.js"),
      ),
    },
  },
  test: {
    // Server code runs in Node.js, and components run in a simulated browser.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["{app,components,evals,lib}/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "**/*.db.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          // Needs TEST_DATABASE_URL, see .env.example.
          name: "db",
          // Locally, each query goes to a remote database.
          testTimeout: 20_000,
          environment: "node",
          include: ["{app,lib}/**/*.db.test.ts"],
          globalSetup: ["./lib/db/testing/global-setup.ts"],
          setupFiles: ["./lib/db/testing/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "components",
          environment: "jsdom",
          include: ["{app,components,lib}/**/*.test.tsx"],
          setupFiles: ["./vitest.setup.ts"],
        },
      },
    ],
  },
});
