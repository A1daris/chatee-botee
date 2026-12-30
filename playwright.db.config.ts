import { defineConfig } from "@playwright/test";
import { readTestDatabaseUrl } from "@/lib/db/testing/database";
import config from "./playwright.config";

const baseURL = "http://localhost:3000";

// The browser tests that need a database. They have their own config, because
// Next.js can't run two dev servers in one folder, and the other tests check the
// app without a database.
export default defineConfig({
  ...config,
  testIgnore: [],
  testMatch: "**/*.db.spec.ts",
  // Each test has its own visitors, so they can run at the same time.
  fullyParallel: true,
  globalSetup: "./e2e/testing/migrate.ts",
  // Inside the folders of the other tests, which run first.
  outputDir: "test-results/db",
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report/db" }],
  ],
  // Locally, each query goes to a remote database.
  expect: { timeout: 10_000 },
  webServer: {
    command: "npm run dev",
    url: baseURL,
    // Wins over DATABASE_URL in .env.local.
    env: { FAKE_AI: "1", DATABASE_URL: readTestDatabaseUrl() },
  },
});
