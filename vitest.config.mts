import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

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
